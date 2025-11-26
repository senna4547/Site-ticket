const http = require('http');
const fs = require('fs');
const path = require('path');

const port = 3000;
const host = 'localhost';

// Tipos de arquivo permitidos
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

const publicDir = path.join(__dirname, '../site/public');

const server = http.createServer((req, res) => {
  let filePath = req.url === '/' ? '/index.html' : req.url;

  // 🚧 Bloqueia acesso direto a scripts do backend
  if (filePath.includes('backend') || filePath.includes('painel.js')) {
    res.writeHead(403, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end('<h1>403 - Acesso negado</h1><p>Este arquivo não é público.</p>', 'utf-8');
  }

  // 🔗 Redireciona /painel para o dashboard HTML correto
  if (filePath === '/painel' || filePath === '/dashboard' || filePath === '/dashboard/') {
    filePath = '/dashboard/dashboard.html';
  }

  const absolutePath = path.join(publicDir, filePath);
  const extname = String(path.extname(absolutePath)).toLowerCase();
  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(absolutePath, (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h1>404 - Página não encontrada</h1><p>O arquivo solicitado (${filePath}) não existe.</p>`, 'utf-8');
      } else {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h1>500 - Erro interno do servidor</h1><p>${error.code}</p>`, 'utf-8');
      }
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

server.listen(port, host, () => {
  console.log(`✅ Servidor rodando: http://${host}:${port}`);
  console.log(`🌐 Página Principal: http://${host}:${port}/`);
  console.log(`🧭 Dashboard: http://${host}:${port}/dashboard/`);
});
