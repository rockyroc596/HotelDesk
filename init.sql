CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE room_types (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE,
    capacity integer NOT NULL CHECK(capacity>0),
    rate numeric(10,2) NOT NULL CHECK(rate>0)
);

CREATE TABLE rooms (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number text NOT NULL UNIQUE,
    type_id integer NOT NULL REFERENCES room_types(id),
    floor integer NOT NULL CHECK(floor>=0),
    active boolean NOT NULL DEFAULT true
);

CREATE TABLE guests (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name text NOT NULL CHECK(length(trim(full_name))>0),
    phone text NOT NULL,
    email text UNIQUE
);

CREATE TABLE bookings (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    guest_id integer NOT NULL REFERENCES guests(id),
    room_id integer NOT NULL REFERENCES rooms(id),
    check_in date NOT NULL,
    check_out date NOT NULL,
    status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','checked_in','checked_out','cancelled')),
    nightly_rate numeric(10,2) NOT NULL CHECK(nightly_rate>0),
    CHECK(check_out>check_in),
    EXCLUDE USING gist(room_id WITH =, daterange(check_in,check_out,'[)') WITH &&) WHERE (status <> 'cancelled')
);

CREATE TABLE payments (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
    amount numeric(10,2) NOT NULL CHECK(amount>0),
    paid_at date NOT NULL DEFAULT CURRENT_DATE,
    method text NOT NULL CHECK(method IN ('cash','card','transfer'))
);

CREATE TABLE services (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE,
    price numeric(10,2) NOT NULL CHECK(price>=0)
);

CREATE TABLE booking_services (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id integer NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    service_id integer NOT NULL REFERENCES services(id),
    quantity integer NOT NULL CHECK(quantity>0),
    unit_price numeric(10,2) NOT NULL CHECK(unit_price>=0),
    UNIQUE(booking_id,service_id)
);

CREATE INDEX idx_bookings_guest ON bookings(guest_id);

CREATE INDEX idx_bookings_dates ON bookings(check_in,check_out);

CREATE INDEX idx_payments_booking ON payments(booking_id);

CREATE VIEW booking_summary AS
SELECT b.id,g.full_name,r.number,b.check_in,b.check_out,b.status,b.nightly_rate, (b.check_out-b.check_in)*b.nightly_rate + COALESCE(s.total,0) AS total,COALESCE(p.paid,0) AS paid, (b.check_out-b.check_in)*b.nightly_rate+COALESCE(s.total,0)-COALESCE(p.paid,0) AS balance
FROM bookings b
JOIN guests g ON g.id=b.guest_id
JOIN rooms r ON r.id=b.room_id
LEFT JOIN (SELECT booking_id,sum(quantity*unit_price) total FROM booking_services
    GROUP BY booking_id) s ON s.booking_id=b.id
LEFT JOIN (SELECT booking_id,sum(amount) paid FROM payments
    GROUP BY booking_id) p ON p.booking_id=b.id;

INSERT INTO room_types(name,capacity,rate)
VALUES
    ('Стандарт',2,1200),
    ('Люкс',3,2400),
    ('Одномісний',1,900);

INSERT INTO rooms(number,type_id,floor)
VALUES
    ('101',1,1),
    ('102',1,1),
    ('201',2,2),
    ('103',3,1);

INSERT INTO guests(full_name,phone,email)
VALUES
    ('Олена Коваль','0500000001','olena@example.test'),
    ('Андрій Бондар','0500000002','andrii@example.test');

INSERT INTO services(name,price)
VALUES
    ('Сніданок',250),
    ('Паркування',150);

INSERT INTO bookings(guest_id,room_id,check_in,check_out,nightly_rate)
VALUES
    (1,1,CURRENT_DATE,CURRENT_DATE+3,1200),
    (2,3,CURRENT_DATE+5,CURRENT_DATE+8,2400);

INSERT INTO booking_services(booking_id,service_id,quantity,unit_price)
VALUES
    (1,1,2,250);

INSERT INTO payments(booking_id,amount,method)
VALUES
    (1,1000,'card');

-- The web application uses a restricted login; password supplied by init shell script.

CREATE ROLE hotel_app NOLOGIN;

GRANT CONNECT ON DATABASE hotel TO hotel_app;

GRANT USAGE ON SCHEMA public TO hotel_app;

GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO hotel_app;

GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO hotel_app;
