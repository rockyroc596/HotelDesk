// Назви розділів та полів інтерфейсу
const schema = {
    room_types: ['Типи номерів', {
            name: 'Назва',
            capacity: 'Місткість',
            rate: 'Ціна за ніч'
        }],
    rooms: ['Номери', {
            number: 'Номер',
            type_id: 'Тип (ID)',
            floor: 'Поверх',
            active: 'Активний'
        }],
    guests: ['Гості', {
            full_name: 'ПІБ',
            phone: 'Телефон',
            email: 'Email'
        }],
    bookings: ['Бронювання', {
            guest_id: 'Гість (ID)',
            room_id: 'Номер (ID)',
            check_in: 'Заїзд',
            check_out: 'Виїзд',
            status: 'Статус',
            nightly_rate: 'Тариф за ніч'
        }],
    payments: ['Платежі', {
            booking_id: 'Бронювання (ID)',
            amount: 'Сума',
            paid_at: 'Дата',
            method: 'Спосіб'
        }],
    services: ['Послуги', { name: 'Назва', price: 'Ціна' }],
    booking_services: ['Послуги бронювання', {
            booking_id: 'Бронювання (ID)',
            service_id: 'Послуга (ID)',
            quantity: 'Кількість',
            unit_price: 'Ціна за одиницю'
        }],
    summary: ['Фінансовий звіт', {}],
    available: ['Вільні номери', {}]
};

// Допоміжний доступ до DOM
const $ = id => document.getElementById(id);

// Поточний стан інтерфейсу
let current = 'bookings', rows = [], editing = null;

// Створення HTML-елементів
function el(tag, text) {
    let e = document.createElement(tag);
    if (text !== undefined)
        e.textContent = String(text ?? '');
    return e;
}

// Створення кнопок
function button(text, fn, cls = '') {
    let b = el('button', text);
    b.type = 'button';
    b.className = cls;
    b.onclick = fn;
    return b;
}

// Обмін даними з сервером
async function api(url, options) {
    let r = await fetch('/api/' + url, options), d = await r.json();
    if (!r.ok)
        throw Error(d.error || 'Помилка');
    return d;
}

// Відображення повідомлень про помилки
function error(e) {
    $('message').textContent = e.message;
}

// Побудова таблиці та кнопок CRUD
function draw(data) {
    let table = el('table');
    let cols = data.length ? Object.keys(data[0]) : [];
    let head = el('tr');
    cols.forEach(k => head.append(el('th', schema[current][1][k] || k)));
    if (current in schema && !['summary', 'available'].includes(current))
        head.append(el('th', 'Дії'));
    table.append(head);
    for (let row of data) {
        let tr = el('tr');
        cols.forEach(k => tr.append(el('td', row[k])));
        if (!['summary', 'available'].includes(current)) {
            let td = el('td');
            td.append(button('Змінити', () => openForm(row)), button('Видалити', async () => {
                if (!confirm('Видалити запис ' + row.id + '?'))
                    return;
                try {
                    await api(`data/${current}/${row.id}`, { method: 'DELETE' });
                    await load();
                }
                catch (e) {
                    error(e);
                }
            }, 'danger'));
            tr.append(td);
        }
        table.append(tr);
    }
    $('content').replaceChildren(data.length ? table : el('p', 'Немає записів'));
}

// Завантаження записів
async function load() {
    let tab = current;
    $('message').textContent = '';
    try {
        rows = await api(tab === 'summary' ? 'summary' : 'data/' + tab);
        if (current === tab)
            draw(rows);
    }
    catch (e) {
        error(e);
    }
}

// Перемикання розділів та пошук
function select(tab) {
    current = tab;
    $('title').textContent = schema[tab][0];
    $('message').textContent = '';
    $('content').replaceChildren();
    [...$('nav').children].forEach(x => x.classList.toggle('selected', x.dataset.tab === tab));
    let tools = el('div');
    tools.className = 'toolbar';
    $('tools').replaceChildren(tools);
    if (tab === 'available') {
        let a = el('input'), b = el('input');
        a.type = b.type = 'date';
        let la = el('label', 'Заїзд'), lb = el('label', 'Виїзд');
        la.append(a);
        lb.append(b);
        tools.append(la, lb, button('Знайти', async () => {
            try {
                $('message').textContent = '';
                draw(await api(`available?from=${a.value}&to=${b.value}`));
            }
            catch (e) {
                error(e);
            }
        }));
        return;
    }
    if (tab !== 'summary')
        tools.append(button('+ Додати', () => openForm()));
    let search = el('input');
    search.placeholder = 'Пошук у таблиці';
    search.oninput = () => draw(rows.filter(r => Object.values(r).some(v => String(v).toLowerCase().includes(search.value.toLowerCase()))));
    tools.append(search);
    load();
}

// Побудова форми додавання або редагування
async function openForm(row) {
    editing = row?.id ?? null;
    $('formTitle').textContent = editing ? 'Редагування' : 'Новий запис';
    $('inputs').replaceChildren();
    const tab = current;
    const refs = {
        guest_id: 'guests',
        room_id: 'rooms',
        type_id: 'room_types',
        booking_id: 'bookings',
        service_id: 'services'
    };
    try {
        for (const [k, label] of Object.entries(schema[tab][1])) {
            let l = el('label', label), i;
            let options = k === 'status' ? ['reserved', 'checked_in', 'checked_out', 'cancelled'] : k === 'method' ? ['cash', 'card', 'transfer'] : k === 'active' ? ['true', 'false'] : null;
            if (refs[k]) {
                i = el('select');
                for (let r of await api('data/' + refs[k])) {
                    let o = el('option', `${r.id} — ${r.full_name || r.number || r.name || ('Бронювання ' + r.id)}`);
                    o.value = r.id;
                    i.append(o);
                }
            }
            else if (options) {
                i = el('select');
                options.forEach(v => {
                    let o = el('option', v);
                    o.value = v;
                    i.append(o);
                });
            }
            else {
                i = el('input');
                if (['check_in', 'check_out', 'paid_at'].includes(k))
                    i.type = 'date';
                else if (['capacity', 'floor', 'quantity', 'rate', 'price', 'amount', 'nightly_rate', 'unit_price'].includes(k)) {
                    i.type = 'number';
                    i.step = ['capacity', 'floor', 'quantity'].includes(k) ? '1' : '0.01';
                }
                else if (k === 'email')
                    i.type = 'email';
                i.required = k !== 'email';
            }
            i.name = k;
            if (row)
                i.value = row[k] ?? '';
            else if (k === 'paid_at')
                i.value = new Date().toISOString().slice(0, 10);
            l.append(i);
            $('inputs').append(l);
        }
        $('dialog').showModal();
    }
    catch (e) {
        error(e);
    }
}

// Закриття форми
$('cancel').onclick = () => $('dialog').close();

// Збереження запису
$('form').onsubmit = async (e) => {
    e.preventDefault();
    let d = Object.fromEntries(new FormData(e.target));
    if (d.email === '')
        d.email = null;
    try {
        await api('data/' + current + (editing ? '/' + editing : ''), {
            method: editing ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(d)
        });
        $('dialog').close();
        await load();
    }
    catch (e) {
        $('dialog').close();
        error(e);
    }
};

// Формування меню
for (let [k, v] of Object.entries(schema)) {
    let b = button(v[0], () => select(k));
    b.dataset.tab = k;
    $('nav').append(b);
}

// Початкове відкриття розділу
select(current);
