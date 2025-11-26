// backend/server.cjs (Versão Completa com Persistência e Agendador)

// --- Importações de Módulos ---
const path = require('path'); 
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;
require('dotenv').config({ path: path.resolve(__dirname, '.env') }); 

// Importa Rotas, Middleware e Managers
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/user');
const botControlRoutes = require('./actions/botControl');
const requireLogin = require('./middleware/requireLogin'); 
const botManager = require('./managers/botManager'); // NOVO
const schedulerManager = require('./managers/schedulerManager'); // NOVO

const app = express();
const port = process.env.PORT || 3000;
const host = process.env.HOST || 'localhost';

// --- CONFIGURAÇÃO DO PASSPORT ---
const discordScopes = ['identify', 'guilds', 'guilds.join'];

passport.serializeUser((user, done) => {
    done(null, { id: user.id, username: user.username, avatar: user.avatar, accessToken: user.accessToken }); 
});
passport.deserializeUser((user, done) => {
    done(null, user);
});

passport.use(new DiscordStrategy({
    clientID: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
    callbackURL: `http://${host}:${port}/auth/callback`, 
    scope: discordScopes
}, (accessToken, refreshToken, profile, done) => {
    profile.accessToken = accessToken; 
    profile.refreshToken = refreshToken;
    return done(null, profile);
}));

// --- CONFIGURAÇÃO DO EXPRESS/SESSÃO ---
app.use(express.json()); 
app.use(session({
    secret: process.env.SESSION_SECRET, 
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 60000 * 60 * 24 }
}));

app.use(passport.initialize());
app.use(passport.session());

// --- ROTAS PÚBLICAS (Login/Logout/Dados do Usuário) ---
app.use('/auth', authRoutes); 
app.use('/auth', userRoutes); 

// --- ROTAS PROTEGIDAS (API de Controle) ---
app.use('/api/bot', requireLogin, botControlRoutes);

// NOVO: Rota para o contador regressivo do Agendador
app.get('/api/scheduler/countdown', requireLogin, (req, res) => {
    const remainingMs = schedulerManager.getRemainingTime();
    res.json({ success: true, remainingMs: remainingMs }); 
});


// --- Servir Arquivos Estáticos ---
const publicDir = path.join(__dirname, '../site/public');

// Middleware para proteger os arquivos estáticos DENTRO da pasta /dashboard
app.use('/dashboard', requireLogin, express.static(publicDir + '/dashboard'));

// ROTA PRINCIPAL DO DASHBOARD
app.get('/dashboard', requireLogin, (req, res) => {
    res.sendFile(path.join(publicDir, 'dashboard/painel.html'));
});

// Servir o restante dos arquivos estáticos (index.html, painel.css, assets, etc.)
app.use(express.static(publicDir));


// --- Início do Servidor e Inicialização CRÍTICA ---
app.listen(port, host, async () => {
    console.log(`Servidor rodando em http://${host}:${port}`);
    
    // NOVO: Tenta religar bots que estavam ligados (Persistência)
    await botManager.restoreBotStates(); 
    
    // NOVO: Inicia o agendamento de desligamento a cada 4 dias
    schedulerManager.initializeScheduler(); 
});