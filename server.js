const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Базовый URL для неофициального, но стабильного API JioSaavn
const JIOSAAVN_API = 'https://saavn.me';

// === Поиск треков ===
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    try {
        const response = await axios.get(`${JIOSAAVN_API}/search/songs`, {
            params: { query }
        });

        const songs = response.data.results || [];
        const tracks = songs.map(song => ({
            id: song.id,
            title: song.name,
            artist: song.primaryArtists || 'Неизвестный исполнитель',
            thumbnail: song.image ? song.image[2]?.link : '', // 500x500 обычно
            duration: formatDuration(song.duration),
            url: song.url || ''
        }));

        res.json(tracks);
    } catch (err) {
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Search failed' });
    }
});

// === Получение аудиопотока ===
app.get('/stream/:songId', async (req, res) => {
    const songId = req.params.songId;
    if (!songId) return res.status(400).send('No song ID');

    console.log(`=== Stream request for song ${songId} ===`);

    try {
        // Получаем информацию о треке
        const songRes = await axios.get(`${JIOSAAVN_API}/song`, {
            params: { id: songId }
        });

        const songData = songRes.data;
        if (!songData || !songData.media_url) {
            return res.status(404).send('No stream URL found');
        }

        // Проксируем аудиопоток
        const audioResponse = await axios({
            method: 'get',
            url: songData.media_url,
            responseType: 'stream',
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        });

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Transfer-Encoding', 'chunked');

        audioResponse.data.on('error', (err) => {
            console.error('Stream proxy error:', err.message);
            if (!res.headersSent) {
                res.status(500).send('Stream error');
            }
        });

        audioResponse.data.pipe(res);
    } catch (err) {
        console.error('Stream setup error:', err.message);
        if (!res.headersSent) {
            res.status(500).send('Setup error: ' + err.message);
        }
    }
});

function formatDuration(seconds) {
    if (!seconds) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
