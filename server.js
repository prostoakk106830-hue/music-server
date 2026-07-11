const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// === Поиск треков через SoundCloud ===
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    try {
        // Используем публичный поиск SoundCloud
        const response = await axios.get('https://api-v2.soundcloud.com/search/tracks', {
            params: {
                q: query,
                client_id: 'WCTHl2NTW7JXl6BZOxyBvR8xM7QL9PkJ', // публичный client_id
                limit: 20,
                offset: 0
            }
        });

        const tracks = response.data.collection.map(track => ({
            id: track.id.toString(),
            title: track.title,
            artist: track.user.username,
            thumbnail: track.artwork_url ? track.artwork_url.replace('large.jpg', 't500x500.jpg') : '',
            duration: formatDuration(track.duration),
            url: track.permalink_url,
            streamUrl: track.stream_url ? `${track.stream_url}?client_id=WCTHl2NTW7JXl6BZOxyBvR8xM7QL9PkJ` : null
        }));

        res.json(tracks);
    } catch (err) {
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Search failed' });
    }
});

// === Потоковое аудио ===
app.get('/stream/:trackId', async (req, res) => {
    const trackId = req.params.trackId;
    if (!trackId) return res.status(400).send('No track ID');

    console.log(`=== Stream request for ${trackId} ===`);

    try {
        // Сначала получаем информацию о треке, чтобы достать stream_url
        const infoRes = await axios.get(`https://api-v2.soundcloud.com/tracks/${trackId}`, {
            params: {
                client_id: 'WCTHl2NTW7JXl6BZOxyBvR8xM7QL9PkJ'
            }
        });

        const streamUrl = infoRes.data.stream_url;
        if (!streamUrl) {
            return res.status(404).send('No stream URL found');
        }

        const fullUrl = `${streamUrl}?client_id=WCTHl2NTW7JXl6BZOxyBvR8xM7QL9PkJ`;

        // Проксируем аудиопоток клиенту
        const audioResponse = await axios({
            method: 'get',
            url: fullUrl,
            responseType: 'stream',
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        });

        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Transfer-Encoding', 'chunked');

        audioResponse.data.on('error', (err) => {
            console.error('Proxy stream error:', err.message);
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

// Вспомогательная функция: форматирование миллисекунд в мин:сек
function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
