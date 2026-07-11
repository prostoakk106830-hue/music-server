const express = require('express');
const cors = require('cors');
const ytSearch = require('yt-search');
const ytdl = require('ytdl-core');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Поиск треков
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
        console.error(err);
        res.status(500).json({ error: 'Search failed' });
    }
});

// Потоковая передача аудио
app.get('/stream/:videoId', async (req, res) => {
    const videoId = req.params.videoId;
    if (!videoId) return res.status(400).send('No video ID');

    try {
        const info = await ytdl.getInfo(videoId);
        const audioFormat = ytdl.chooseFormat(info.formats, { quality: 'highestaudio' });
        
        if (!audioFormat) {
            return res.status(404).send('No audio format found');
        }

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Transfer-Encoding', 'chunked');

        const stream = ytdl(videoId, { format: audioFormat });
        stream.on('error', (err) => {
            console.error('Stream error:', err);
            res.end();
        });

        stream.pipe(res);
    } catch (err) {
        console.error(err);
        res.status(500).send('Stream error');
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});