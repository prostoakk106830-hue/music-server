const express = require('express');
const cors = require('cors');
const ytSearch = require('yt-search');
const ytdl = require('@distube/ytdl-core');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// === Поиск ===
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    try {
        const result = await ytSearch(query);
        const tracks = result.videos
            .filter(v => v.duration && v.duration.seconds > 0)
            .slice(0, 20)
            .map(v => ({
                id: v.videoId,
                title: v.title,
                artist: v.author?.name || 'Неизвестный исполнитель',
                thumbnail: v.thumbnail,
                duration: v.duration.timestamp,
                url: `https://youtube.com/watch?v=${v.videoId}`
            }));
        res.json(tracks);
    } catch (err) {
        console.error('Search error:', err);
        res.status(500).json({ error: 'Search failed' });
    }
});

// === Стриминг аудио ===
app.get('/stream/:videoId', async (req, res) => {
    const videoId = req.params.videoId;
    if (!videoId) return res.status(400).send('No video ID');

    console.log(`\n=== Stream request for ${videoId} ===`);

    const requestOptions = {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Connection': 'keep-alive',
        }
    };

    let cookiePath = path.join(__dirname, 'cookies.txt');
    if (fs.existsSync(cookiePath)) {
        console.log('Using cookies file');
        requestOptions.headers['Cookie'] = fs.readFileSync(cookiePath, 'utf-8').trim();
    }

    try {
        const info = await ytdl.getInfo(videoId, { requestOptions });
        const audioFormat = ytdl.chooseFormat(info.formats, { quality: 'highestaudio' });

        if (!audioFormat) {
            console.error('No audio format found');
            return res.status(404).send('No audio format found');
        }

        console.log(`Selected format: ${audioFormat.itag}, codec: ${audioFormat.codecs}, bitrate: ${audioFormat.audioBitrate}`);

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Transfer-Encoding', 'chunked');
        res.setHeader('Cache-Control', 'no-cache');

        const stream = ytdl(videoId, {
            format: audioFormat,
            requestOptions,
            highWaterMark: 1024 * 1024
        });

        stream.on('error', (err) => {
            console.error('!!! STREAM ERROR:', err.message);
            if (!res.headersSent) {
                res.status(500).send(`Stream error: ${err.message}`);
            }
        });

        stream.on('end', () => {
            console.log(`Stream finished for ${videoId}`);
        });

        stream.pipe(res);
    } catch (err) {
        console.error('!!! SETUP ERROR:', err.message);
        if (!res.headersSent) {
            res.status(500).send(`Setup error: ${err.message}`);
        }
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
