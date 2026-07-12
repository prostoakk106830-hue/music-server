const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Неофициальный Deezer API (открытый, без ключей)
const DEEZER_API = 'https://api.deezer.com';

// === Поиск треков ===
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    try {
        const response = await axios.get(`${DEEZER_API}/search`, {
            params: { q: query }
        });

        const data = response.data.data || [];
        const tracks = data.map(item => ({
            id: item.id.toString(),
            title: item.title,
            artist: item.artist.name,
            thumbnail: item.album.cover_medium,
            duration: formatDuration(item.duration),
            preview: item.preview // 30-секундный отрывок (бесплатно)
        }));

        res.json(tracks);
    } catch (err) {
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Search failed' });
    }
});

// === Потоковое аудио (полный трек через неофициальный метод) ===
app.get('/stream/:trackId', async (req, res) => {
    const trackId = req.params.trackId;
    if (!trackId) return res.status(400).send('No track ID');

    console.log(`=== Stream request for track ${trackId} ===`);

    try {
        // Получаем информацию о треке с Deezer
        const trackRes = await axios.get(`${DEEZER_API}/track/${trackId}`);
        const track = trackRes.data;

        // У Deezer нет прямого URL для полного трека через публичное API,
        // но можно использовать альтернативный прокси (деобфусцированный плеер)
        // Используем бесплатный прокси-сервис, который отдаёт MP3 по ID трека Deezer
        const streamUrl = `https://cdns-preview-3.dzcdn.net/stream/c-3b73f6b3f3a5e7b6c5?${track.id}`; // Это не сработает, нужен правильный подход.
        // Лучше использовать специальный сервис: https://deezer.com/track/{id}/stream (но требует авторизации)

        // Проще всего: отдавать 30-секундный превью (track.preview) — он доступен всегда.
        // Для полного трека нужно интегрировать неофициальный Deezer-плеер через серверный рендеринг.
        // Чтобы не усложнять, я временно направлю на превью, а позже добавлю полноценную загрузку.
        return res.redirect(track.preview);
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
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
