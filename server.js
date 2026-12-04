// Підключення бібліотек
const express = require('express');

const { Pool, types } = require('pg');

// Налаштування дат і підключення до PostgreSQL
types.setTypeParser(1082, x => x);

const pool = new Pool();

const app = express();

// Налаштування Express
app.use(express.json({ limit: '32kb' }));

app.use(express.static('public'));

// Дозволені таблиці та поля для CRUD
const fields = {
    room_types: ['name', 'capacity', 'rate'],
    rooms: ['number', 'type_id', 'floor', 'active'],
    guests: ['full_name', 'phone', 'email'],
    bookings: ['guest_id', 'room_id', 'check_in', 'check_out', 'status', 'nightly_rate'],
    payments: ['booking_id', 'amount', 'paid_at', 'method'],
    services: ['name', 'price'],
    booking_services: ['booking_id', 'service_id', 'quantity', 'unit_price']
};

// Обробка асинхронних помилок
const route = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

// Фінансовий звіт
app.get('/api/summary', route(async (req, res) => res.json((await pool.query('SELECT * FROM booking_summary ORDER BY id')).rows)));

// Пошук вільних номерів
app.get('/api/available', route(async (req, res) => {
    const { from, to } = req.query;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(to || '') || from >= to)
        return res.status(400).json({ error: 'Вкажіть коректний період' });
    res.json((await pool.query(`SELECT r.id,r.number,t.name,t.rate FROM rooms r JOIN room_types t ON t.id=r.type_id WHERE r.active AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.room_id=r.id AND b.status<>'cancelled' AND b.check_in<$2::date AND b.check_out>$1::date) ORDER BY r.number`, [from, to])).rows);
}));

// Перевірка назви таблиці
app.param('table', (req, res, next, t) => Object.hasOwn(fields, t) ? next() : res.status(404).json({ error: 'Невідома таблиця' }));

// Читання записів (Read)
app.get('/api/data/:table', route(async (req, res) => res.json((await pool.query(`SELECT * FROM ${req.params.table} ORDER BY id`)).rows)));

// Створення запису (Create)
app.post('/api/data/:table', route(async (req, res) => {
    const t = req.params.table, c = fields[t];
    const v = c.map(k => req.body[k] ?? null);
    const r = await pool.query(`INSERT INTO ${t} (${c.join(',')}) VALUES (${c.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`, v);
    res.status(201).json(r.rows[0]);
}));

// Оновлення запису (Update)
app.put('/api/data/:table/:id', route(async (req, res) => {
    const t = req.params.table, c = fields[t];
    const r = await pool.query(`UPDATE ${t} SET ${c.map((k, i) => k + '=$' + (i + 1)).join(',')} WHERE id=$${c.length + 1} RETURNING *`, [...c.map(k => req.body[k] ?? null), req.params.id]);
    res.status(r.rowCount ? 200 : 404).json(r.rows[0] || { error: 'Не знайдено' });
}));

// Видалення запису (Delete)
app.delete('/api/data/:table/:id', route(async (req, res) => {
    const r = await pool.query(`DELETE FROM ${req.params.table} WHERE id=$1 RETURNING id`, [req.params.id]);
    res.status(r.rowCount ? 200 : 404).json(r.rows[0] || { error: 'Не знайдено' });
}));

// Обробка помилок PostgreSQL
app.use((err, req, res, next) => {
    const msg = {
        '23P01': 'Номер уже заброньовано на цей період',
        '23503': 'Запис пов’язаний з іншими даними або не існує',
        '23505': 'Таке значення вже існує',
        '23514': 'Порушено правило перевірки даних',
        '23502': 'Заповніть обов’язкові поля',
        '22P02': 'Неправильний формат значення',
        '22007': 'Некоректна дата',
        '22008': 'Некоректна дата'
    };
    console.error(err.code || err.message);
    res.status(msg[err.code] ? 400 : 500).json({ error: msg[err.code] || 'Помилка сервера' });
});

// Запуск HTTP-сервера
app.listen(3000, '0.0.0.0', () => console.log('HotelDesk: http://localhost:3000'));
