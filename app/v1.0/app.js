const express = require('express');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;
const VERSION = process.env.APP_VERSION || '1.0.0';
const ENV_NAME = process.env.ENVIRONMENT_NAME || 'blue';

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
    environment: ENV_NAME
  });
});

// CRUD Endpoints for Users
app.post('/api/users', async (req, res) => {
  const { username, email } = req.body;
  if (!username || !email) {
    return res.status(400).json({ error: 'Username and email are required' });
  }

  try {
    const result = await pool.query(
      'INSERT INTO users (username, email) VALUES ($1, $2) RETURNING id, username, email',
      [username, email]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.get('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query('SELECT id, username, email FROM users WHERE id = $1', [id]);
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
  const { username, email } = req.body;
  
  if (!username && !email) {
    return res.status(400).json({ error: 'Username or email must be provided to update' });
  }

  try {
    const fields = [];
    const values = [];
    let idx = 1;

    if (username !== undefined) {
      fields.push(`username = $${idx++}`);
      values.push(username);
    }
    if (email !== undefined) {
      fields.push(`email = $${idx++}`);
      values.push(email);
    }
    values.push(id);

    const query = `UPDATE users SET ${fields.join(', ')} WHERE id = $${idx} RETURNING id, username, email`;
    const result = await pool.query(query, values);
    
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
