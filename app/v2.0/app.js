const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;
const VERSION = process.env.APP_VERSION || '2.0.0';
const ENV_NAME = process.env.ENVIRONMENT_NAME || 'green';

// Feature flags
let features = {
  phoneNumber: process.env.FEATURE_PHONE_NUMBER_ENABLED === 'true',
  profilePicture: process.env.FEATURE_PROFILE_PICTURE_ENABLED === 'true'
};

// Postgres configuration
const pool = new Pool({
  user: process.env.POSTGRES_USER || 'user',
  host: process.env.POSTGRES_HOST || 'db',
  database: process.env.POSTGRES_DB || 'appdb',
  password: process.env.POSTGRES_PASSWORD || 'password',
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
});

let isReady = false;
let isShuttingDown = false;

// Initialize Database
async function initDB() {
  const query = `
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL
    );
  `;
  try {
    await pool.query(query);
    console.log('Database initialized successfully.');
    isReady = true;
  } catch (error) {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  }
}

// Health Probes
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'healthy' });
});

app.get('/health/live', (req, res) => {
  res.status(200).json({ status: 'alive' });
});

app.get('/health/ready', (req, res) => {
  if (isReady && !isShuttingDown) {
    res.status(200).json({ status: 'ready' });
  } else {
    res.status(503).json({ status: 'not ready or shutting down' });
  }
});

// Version Endpoint
app.get('/api/version', (req, res) => {
  res.status(200).json({
    version: VERSION,
    environment: ENV_NAME,
    features: features
  });
});

// Feature Flags Endpoints
app.get('/api/features', (req, res) => {
  res.status(200).json(features);
});

app.put('/api/features/:name', (req, res) => {
  const { name } = req.params;
  const { enabled } = req.body;
  if (typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'enabled must be a boolean' });
  }
  if (features[name] !== undefined) {
    features[name] = enabled;
    res.status(200).json({ message: `Feature ${name} updated.` });
  } else {
    res.status(404).json({ error: `Feature ${name} not found.` });
  }
});

// CRUD Endpoints for Users
app.post('/api/users', async (req, res) => {
  const { username, email, phone_number, profile_picture_url } = req.body;
  if (!username || !email) {
    return res.status(400).json({ error: 'Username and email are required' });
  }

  try {
    const dbFields = ['username', 'email'];
    const dbValues = [username, email];
    let idx = 3;

    if (features.phoneNumber && phone_number !== undefined) {
      dbFields.push('phone_number');
      dbValues.push(phone_number);
    }
    if (features.profilePicture && profile_picture_url !== undefined) {
      dbFields.push('profile_picture_url');
      dbValues.push(profile_picture_url);
    }

    const placeholders = dbValues.map((_, i) => `$${i + 1}`).join(', ');
    const returningFields = ['id', ...dbFields].join(', ');
    
    const query = `INSERT INTO users (${dbFields.join(', ')}) VALUES (${placeholders}) RETURNING ${returningFields}`;
    const result = await pool.query(query, dbValues);
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.get('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const dbFields = ['id', 'username', 'email'];
    if (features.phoneNumber) dbFields.push('phone_number');
    if (features.profilePicture) dbFields.push('profile_picture_url');

    const result = await pool.query(`SELECT ${dbFields.join(', ')} FROM users WHERE id = $1`, [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const { username, email, phone_number, profile_picture_url } = req.body;
  
  try {
    const dbFields = [];
    const dbValues = [];
    let idx = 1;

    if (username !== undefined) {
      dbFields.push(`username = $${idx++}`);
      dbValues.push(username);
    }
    if (email !== undefined) {
      dbFields.push(`email = $${idx++}`);
      dbValues.push(email);
    }
    if (features.phoneNumber && phone_number !== undefined) {
      dbFields.push(`phone_number = $${idx++}`);
      dbValues.push(phone_number);
    }
    if (features.profilePicture && profile_picture_url !== undefined) {
      dbFields.push(`profile_picture_url = $${idx++}`);
      dbValues.push(profile_picture_url);
    }

    if (dbFields.length === 0) {
      return res.status(400).json({ error: 'No fields provided to update' });
    }

    dbValues.push(id);
    
    const returningFields = ['id', 'username', 'email'];
    if (features.phoneNumber) returningFields.push('phone_number');
    if (features.profilePicture) returningFields.push('profile_picture_url');

    const query = `UPDATE users SET ${dbFields.join(', ')} WHERE id = $${idx} RETURNING ${returningFields.join(', ')}`;
    const result = await pool.query(query, dbValues);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    res.status(200).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// Graceful Shutdown
const server = app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
  initDB();
});

const gracefulShutdown = () => {
  console.log('Received kill signal, shutting down gracefully');
  isShuttingDown = true;

  // Let existing requests finish
  setTimeout(() => {
    console.log('Closed out remaining connections');
    server.close(() => {
      pool.end();
      console.log('HTTP server closed');
      process.exit(0);
    });
  }, 5000); // Wait 5s for existing connections before forcefully closing
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
