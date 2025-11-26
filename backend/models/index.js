// index.js (Modificado para Depender Apenas do TOKEN)
console.log('1. Iniciando o bot...');
require('dotenv').config();
console.log('2. dotenv carregado');

const token = process.env.TOKEN;
// GUILD_ID agora é opcional, mas recomendado para desenvolvimento
const guildId = process.env.GUILD_ID; 

// --- Validação Mínima ---
if (!token) {
    console.error('--- ERRO DE CONFIGURAÇÃO CRÍTICO ---');
    console.error('  -> TOKEN não encontrado no .env');
    console.error('--------------------------------------');
    process.exit(1);
}
if (!guildId) {
    // Apenas aviso, o bot continua
    console.warn('3. Aviso: GUILD_ID não encontrado no .env. Comandos de barra (/) NÃO serão registrados em nenhuma Guild. Adicione o ID do seu servidor de testes para registrar os comandos.');
}
console.log('3. Token encontrado. Preparando para logar...');

const { Client, GatewayIntentBits, REST, Routes, Collection, PermissionsBitField } = require('discord.js');
const fs = require('fs');
const path = require('path');
console.log('4. discord.js e fs carregados');


// Inicializar cliente Discord
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers
    ],
});
console.log('5. Cliente Discord inicializado');

client.commands = new Collection();

// Carregar comandos
console.log('6. Carregando comandos...');
const commandFiles = fs.readdirSync(path.join(__dirname, 'commands')).filter(file => file.endsWith('.js'));
for (const file of commandFiles) {
    try {
        const command = require(`./commands/${file}`);
        client.commands.set(command.data.name, command);
        console.log(`7. Comando carregado: ${file}`);
    } catch (error) {
        console.error(`Erro ao carregar comando ${file}:`, error);
    }
}

// Carregar handlers
console.log('8. Carregando handlers...');
try {
    require('./handlers/buttonHandler')(client);
    console.log('9. Handler carregado: buttonHandler.js');
} catch (error) {
    console.error('Erro ao carregar buttonHandler.js:', error);
}
try {
    require('./handlers/modalHandler')(client);
    console.log('9. Handler carregado: modalHandler.js');
} catch (error) {
    console.error('Erro ao carregar modalHandler.js:', error);
}

// Inicializar REST e comandos JSON
const rest = new REST({ version: '10' }).setToken(token);
const commandsJSON = client.commands.map(cmd => cmd.data.toJSON());

// Handler para interações
client.on('interactionCreate', async interaction => {
    if (interaction.isChatInputCommand()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) return;
        try {
            await command.execute(interaction);
        } catch (error) {
            console.error('Erro ao executar comando:', error);
            // Resposta privada (ephemeral: true) em caso de erro
            await interaction.reply({ content: 'Erro ao executar o comando!', ephemeral: true }).catch(console.error);
        }
    }
    // Os handlers de button e modal já adicionam seus próprios listeners
});

// Evento ready: Geração da URL e Registro de Comandos
client.once('ready', async () => {
    console.log('10. Bot online!');
    console.log(`11. Logado como ${client.user.tag}`);

    // --- GERAÇÃO DA URL (CLIENT_ID OBTIDO AUTOMATICAMENTE) ---
    const clientId = client.user.id;
    console.log('12. Gerando arquivo da URL de Convite...');
    try {
        const permissionsInt = [
            PermissionsBitField.Flags.ViewChannel,
            PermissionsBitField.Flags.SendMessages,
            PermissionsBitField.Flags.EmbedLinks
        ].reduce((acc, perm) => acc | perm, 0n);

        const scopes = ['bot', 'applications.commands'];
        
        const inviteUrl = `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=${permissionsInt}&scope=${scopes.join('%20')}`;
        
        const fileName = 'url_generator.txt';
        fs.writeFileSync(fileName, inviteUrl, 'utf-8');
        
        console.log(`13. ✅ Arquivo "${fileName}" gerado com sucesso!`);
        console.log(`    Link: ${inviteUrl}`);

    } catch (error) {
        console.error('Erro ao gerar o arquivo de URL:', error);
    }
    // --- FIM DA GERAÇÃO DA URL ---

    // --- REGISTRO DE COMANDOS NA GUILD (Uso "privado") ---
    if (guildId) {
        console.log(`14. Registrando comandos na Guild de Desenvolvimento (ID: ${guildId})...`);
        try {
            // Usa o client.user.id (CLIENT_ID) obtido automaticamente
            await rest.put(Routes.applicationGuildCommands(clientId, guildId), { body: commandsJSON });
            console.log('15. Comandos registrados na Guild com sucesso! (Uso "privado")');
        } catch (error) {
            console.error('Erro ao registrar comandos na Guild:', error);
        }
    } else {
        console.log('14. GUILD_ID não fornecido. Comandos NÃO registrados.');
    }
});

// Logar no Discord
console.log('16. Logando no Discord...');
client.login(token).catch(error => {
    console.error('Erro ao logar no Discord:', error);
});

// Tratamento global de erros para evitar desligar o bot
process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection:", reason);
});
process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception:", err);
});
process.on("uncaughtExceptionMonitor", (err, origin) => {
    console.error("Uncaught Exception Monitor:", err, origin);
});