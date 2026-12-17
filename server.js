const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'secretpassword',
  database: process.env.DB_NAME || 'carwash_db',
  port: 5432,
});

const initDB = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id SERIAL PRIMARY KEY,
        customer_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        car_brand VARCHAR(50) DEFAULT '',
        car_model VARCHAR(100) DEFAULT '',
        license_plate VARCHAR(50) NOT NULL,
        car_type VARCHAR(50) NOT NULL,
        service_package VARCHAR(100) NOT NULL,
        price INT DEFAULT 0,
        payment_method VARCHAR(50) DEFAULT 'promptpay',
        booking_date VARCHAR(20) NOT NULL,
        booking_time VARCHAR(30) NOT NULL,
        status VARCHAR(30) DEFAULT 'รอดำเนินการ',
        payment_status VARCHAR(30) DEFAULT 'ยังไม่ชำระ',
        secret_code VARCHAR(50) DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS car_brand VARCHAR(50) DEFAULT '';`);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS car_model VARCHAR(100) DEFAULT '';`);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'promptpay';`);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS price INT DEFAULT 0;`);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) DEFAULT 'ยังไม่ชำระ';`);
    await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS secret_code VARCHAR(50) DEFAULT '';`);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS packages (
        id SERIAL PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        price INT NOT NULL,
        description VARCHAR(255) DEFAULT '',
        image_url TEXT DEFAULT ''
      );
    `);

    const pkgCheck = await pool.query('SELECT COUNT(*) FROM packages');
    if (parseInt(pkgCheck.rows[0].count) === 0) {
      await pool.query(`
        INSERT INTO packages (name, price, description, image_url) VALUES
        ('ล้างสี + ดูดฝุ่นมาตรฐาน', 150, 'ล้างทำความสะอาดภายนอก ดูดฝุ่นภายใน เช็ดยางดำ', 'https://images.unsplash.com/photo-1520340356584-f9917d1eea6f?auto=format&fit=crop&w=600&q=80'),
        ('ล้างสี + ดูดฝุ่น + เคลือบเงา', 290, 'เพิ่มน้ำยาเคลือบเงาสีรถ ป้องกันคราบน้ำและฝุ่น', 'https://images.unsplash.com/photo-1607860108855-64acf2078ed9?auto=format&fit=crop&w=600&q=80'),
        ('ซักเบาะ + ฟอกพรมภายใน', 890, 'ทำความสะอาดเบาะและพรมฆ่าเชื้อโรคขจัดกลิ่นอับ', 'https://images.unsplash.com/photo-1507136566006-cfc505b114fc?auto=format&fit=crop&w=600&q=80'),
        ('ขัดเคลือบสีเต็มระบบ (Full Detailing)', 1500, 'ลบรอยขนแมว ขัดเงาเต็มระบบ พร้อมเคลือบห้องเครื่อง', 'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=600&q=80');
      `);
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        fullname VARCHAR(100) NOT NULL,
        phone VARCHAR(20) UNIQUE NOT NULL,
        password VARCHAR(100) NOT NULL,
        role VARCHAR(20) DEFAULT 'customer'
      );
    `);

    console.log('เชื่อมต่อฐานข้อมูล Sawang Tech Car Wash สำเร็จ!');
  } catch (err) {
    console.error('กำลังรอฐานข้อมูลพร้อมใช้งาน...', err.message);
    setTimeout(initDB, 3000);
  }
};
initDB();

// สมัครสมาชิก & ล็อกอิน
app.post('/api/register', async (req, res) => {
  const { fullname, phone, password } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO users (fullname, phone, password, role) VALUES ($1, $2, $3, $4) RETURNING id, fullname, phone, role',
      [fullname, phone, password, 'customer']
    );
    res.status(201).json({ success: true, user: result.rows[0] });
  } catch (err) {
    res.status(400).json({ success: false, message: 'เบอร์โทรศัพท์นี้ถูกใช้งานแล้ว' });
  }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (username === 'admin' && password === 'admin1234') {
    return res.json({ success: true, user: { fullname: 'ผู้ดูแลระบบ (Admin)', role: 'admin' } });
  }
  try {
    const result = await pool.query('SELECT id, fullname, phone, role FROM users WHERE phone = $1 AND password = $2', [username, password]);
    if (result.rows.length > 0) {
      return res.json({ success: true, user: result.rows[0] });
    }
    res.status(401).json({ success: false, message: 'ชื่อผู้ใช้/เบอร์โทร หรือรหัสผ่านไม่ถูกต้อง' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// แพ็กเกจบริการ
app.get('/api/packages', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM packages ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/packages', async (req, res) => {
  const { name, price, description, image_url } = req.body;
  const defaultImg = 'https://images.unsplash.com/photo-1601362840469-51e4d8d58785?auto=format&fit=crop&w=600&q=80';
  try {
    const result = await pool.query(
      'INSERT INTO packages (name, price, description, image_url) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, parseInt(price), description || '', image_url || defaultImg]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/packages/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM packages WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ดึงตารางคิว (ซ่อนข้อมูลส่วนตัวของลูกค้าคนอื่น)
app.get('/api/bookings', async (req, res) => {
  const role = req.query.role || 'guest';
  const userPhone = req.query.phone || '';
  try {
    const result = await pool.query('SELECT * FROM bookings ORDER BY id DESC');
    const safeRows = result.rows.map(row => {
      if (role === 'admin' || (userPhone && row.phone === userPhone)) {
        return { ...row, is_owner: true };
      }
      return {
        id: row.id,
        car_type: row.car_type,
        booking_date: row.booking_date,
        booking_time: row.booking_time,
        status: row.status,
        is_owner: false
      };
    });
    res.json(safeRows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ตรวจสอบคิวรายบุคคลผ่านรหัส QR ลับ
app.get('/api/bookings/verify/:id', async (req, res) => {
  const { id } = req.params;
  const { code } = req.query;
  try {
    const result = await pool.query('SELECT * FROM bookings WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'ไม่พบข้อมูลคิวนี้' });
    const booking = result.rows[0];
    if (booking.secret_code && booking.secret_code !== code) {
      return res.status(403).json({ error: 'QR Code ไม่ถูกต้องหรือไม่มีสิทธิ์เข้าถึงข้อมูลคิวนี้' });
    }
    res.json(booking);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// สร้างการจองใหม่
app.post('/api/bookings', async (req, res) => {
  const { customer_name, phone, car_brand, car_model, license_plate, car_type, service_package, price, payment_method, booking_date, booking_time } = req.body;
  const secret_code = Math.random().toString(36).substring(2, 10).toUpperCase();
  try {
    const result = await pool.query(
      `INSERT INTO bookings (customer_name, phone, car_brand, car_model, license_plate, car_type, service_package, price, payment_method, booking_date, booking_time, secret_code)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
      [customer_name, phone, car_brand, car_model, license_plate, car_type, service_package, price, payment_method, booking_date, booking_time, secret_code]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/bookings/:id', async (req, res) => {
  const { id } = req.params;
  const { status, payment_status } = req.body;
  try {
    if (status) await pool.query('UPDATE bookings SET status = $1 WHERE id = $2', [status, id]);
    if (payment_status) await pool.query('UPDATE bookings SET payment_status = $1 WHERE id = $2', [payment_status, id]);
    res.json({ message: 'อัปเดตสำเร็จ' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/bookings/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM bookings WHERE id = $1', [req.params.id]);
    res.json({ message: 'ลบรายการสำเร็จ' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`ระบบ จองล้างสว่างเทคนิค ทำงานที่ http://localhost:${PORT}`);
});