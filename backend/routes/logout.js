// --- Importações de Módulos ---
const path = require('path'); 
require('dotenv').config({ path: path.resolve(__dirname, '.env') }); 

const express = require('express');
const session = require('express-session');
const passport = require('passport');
const DiscordStrategy = require('passport-discord').Strategy;

const app = express();
const port = 3000;
const host = 'localhost';

const GUILD_ID = '1398484906610262116'; 
const discordScopes = ['identify', 'guilds', 'guilds.join'];

// --- Configuração do Passport (Login) ---

passport.serializeUser((user, done) => {
    // Guarda apenas as informações essenciais do usuário (ID, nome, avatar, token)
    done(null, {
        id: user.id,
        username: user.username,
        discriminator: user.discriminator,
        avatar: user.avatar,
        accessToken: user.accessToken,
    }); 
});
passport.deserializeUser((user, done) => {
    done(null, user);
});

// Configura a estratégia de login do Discord
passport.use(new DiscordStrategy({
    clientID: process.env.DISCORD_CLIENT_ID,
    clientSecret: process.env.DISCORD_CLIENT_SECRET,
    callbackURL: `http://${host}:${port}/backend/routes/callback`, 
    scope: discordScopes
}, (accessToken, refreshToken, profile, done) => {
    // Anexa o accessToken ao objeto profile antes de passá-lo para a sessão
    profile.accessToken = accessToken; 
    profile.refreshToken = refreshToken;
    return done(null, profile);
}));

// --- Configuração do Express/Sessão ---

app.use(session({
    secret: process.env.SESSION_SECRET, 
    resave: false,
    saveUninitialized: false,
    cookie: { 
        maxAge: 60000 * 60 * 24 // 1 dia
    }
}));

app.use(passport.initialize());
app.use(passport.session());

// Função para verificar se o usuário está logado (Middleware)
const isAuthenticated = (req, res, next) => {
    if (req.isAuthenticated()) {
        return next();
    }
    // Se não estiver logado, redireciona para a página inicial
    res.redirect('/');
};

// --- Rotas da API e Autenticação ---

// NOVA ROTA: Retorna as informações do usuário logado (para o frontend)
app.get('/auth/user', (req, res) => {
    if (req.user) {
        // Envia apenas os dados seguros e essenciais
        res.json({
            isLoggedIn: true,
            id: req.user.id,
            username: req.user.username,
            avatar: req.user.avatar,
        });
    } else {
        res.json({ isLoggedIn: false });
    }
});


// 1. Rota de Login (Início)
app.get('/auth/discord', passport.authenticate('discord', { scope: discordScopes }));

// 2. Rota de Callback (Onde o Discord retorna)
app.get('/backend/routes/callback', 
    passport.authenticate('discord', {
        failureRedirect: '/' 
    }),
    async (req, res) => {
        // Importação dinâmica para node-fetch
        const { default: fetch } = await import('node-fetch'); 

        const userId = req.user.id;
        const accessToken = req.user.accessToken;

        try {
            // Lógica de AUTO-JOIN
            const apiResponse = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userId}`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bot ${process.env.DISCORD_BOT_TOKEN}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    access_token: accessToken 
                })
            });

            if (apiResponse.ok || apiResponse.status === 201 || apiResponse.status === 204) {
                console.log(`✅ Usuário ${userId} adicionado/verificado no servidor.`);
            } else {
                console.error('⚠️ Falha ao adicionar usuário ao servidor:', apiResponse.status, await apiResponse.text());
            }
            
        } catch (error) {
            console.error('❌ Erro na requisição de auto-join:', error);
        }

        // Redireciona para o Dashboard após o login e auto-join
        res.redirect('/dashboard/painel.html');
    }
);

// 3. Rota de Logout
// Mudança: usa req.logout com callback para garantir que a sessão seja limpa
app.get('/auth/logout', (req, res, next) => {
    req.logout((err) => {
        if (err) { return next(err); }
        // Após o logout, limpa a sessão manualmente para garantir
        req.session.destroy(() => {
            res.redirect('/');
        });
    });
});

// --- Servir Arquivos Estáticos ---
const publicDir = path.join(__dirname, '../site/public');
app.use(express.static(publicDir));

app.listen(port, host, () => {
    console.log(`✅ Servidor rodando: http://${host}:${port}`);
});