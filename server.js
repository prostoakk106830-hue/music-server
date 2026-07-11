const express = require('express');
const cors = require('cors');
const axios = require('axios'); // нужно будет добавить в package.json

const app = express();
const PORT = process.env.PORT || 3000;

// Базовый URL Piped API (можно сменить на другой инстанс, если этот упадёт)
const PIPED_API = 'https://pipedapi-libre.kavin.rocks';

app.use(cors());
app.use(express.json());

// === Поиск треков через Piped ===
app.get('/search', async (req, res) => {
    const query = req.query.q;
    if (!query) return res.status(400).json({ error: 'Query is required' });

    try {
        const response = await axios.get(`${PIPED_API}/search`, {
            params: {
                q: query,
                filter: 'videos' // только видео, но для музыки норм
            }
        });

        const items = response.data.items || [];
        const tracks = items
            .filter(item => item.type === 'stream') // убираем плейлисты и каналы
            .slice(0, 20)
            .map(item => ({
                id: item.url ? item.url.split('v=')[1] : item.id, // извлекаем videoId
                title: item.title,
                artist: item.uploaderName || 'Неизвестный исполнитель',
                thumbnail: item.thumbnail,
                duration: item.duration,
                url: item.url || `https://youtube.com/watch?v=${item.id}`
            }));

        res.json(tracks);
    } catch (err) {
        console.error('Search error:', err.message);
        res.status(500).json({ error: 'Search failed' });
    }
});

// === Стриминг аудио через Piped ===
app.get('/stream/:videoId', async (req, res) => {
    const videoId = req.params.videoId;
    if (!videoId) return res.status(400).send('No video ID');

    console.log(`=== Stream request for ${videoId} ===`);

    try {
        // 1. Получаем информацию о потоках через Piped
        const infoRes = await axios.get(`${PIPED_API}/streams/${videoId}`);
        const streams = infoRes.data;

        // Ищем аудиодорожку (audioStreams)
        const audioStreams = streams.audioStreams || [];
        if (audioStreams.length === 0) {
            return res.status(404).send('No audio stream found');
        }

        // Берём самую качественную (обычно последняя в массиве с наибольшим bitrate)
        const bestAudio = audioStreams.reduce((best, current) => {
            return (current.bitrate > best.bitrate) ? current : best;
        }, audioStreams[0]);

        console.log(`Selected audio: ${bestAudio.codec}, bitrate: ${bestAudio.bitrate}kbps`);

        // 2. Piped возвращает прямую ссылку на аудиофайл (на своём же сервере)
        const audioUrl = bestAudio.url;

        // 3. Проксируем поток клиенту
        const audioResponse = await axios({
            method: 'get',
            url: audioUrl,
            responseType: 'stream',
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; MusicPlayer/1.0)'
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

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
