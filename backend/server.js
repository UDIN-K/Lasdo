const path = require('path');
const fs = require('fs');
const http = require('http');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const express = require('express');
const cors = require('cors');
const apiRoutes = require('./src/routes');
const { errorHandler } = require('./src/middlewares/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;
const isTest = process.env.NODE_ENV === 'test';
const isViteDev =
  !isTest &&
  process.env.NODE_ENV !== 'production' &&
  process.argv.includes('--vite-dev');

// Middleware
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request Logger (Development)
app.use((req, res, next) => {
  if (!isTest) {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  }
  next();
});

// API Routes
app.use('/api', apiRoutes);

// 404 Handler for undefined API routes
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan.`,
  });
});

const frontendDist = path.join(__dirname, '../frontend/dist');

function mountStaticFrontend() {
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        return res.sendFile(path.join(frontendDist, 'index.html'));
      }
      next();
    });
  }
}

async function startServer() {
  const httpServer = http.createServer(app);

  if (isViteDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, '../vite.config.mjs'),
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    mountStaticFrontend();
  }

  app.use(errorHandler);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`🚀 Lasdo Family Futsal Server aktif di port ${PORT}`);
    console.log(`🌐 App URL: http://localhost:${PORT}`);
    console.log(`📍 Endpoint API: http://localhost:${PORT}/api`);
    console.log(
      `⚙️  Mode: ${isViteDev ? 'development (Vite HMR + Express)' : 'production (Static + Express)'}`
    );
    console.log(`⚽ Capstone Asah 2026 - Tim A26-CS150`);
    console.log(`=======================================================`);
  });
}

if (isTest) {
  mountStaticFrontend();
  app.use(errorHandler);
} else {
  startServer().catch((err) => {
    console.error('Gagal menjalankan server:', err);
    process.exit(1);
  });
}

module.exports = app;
