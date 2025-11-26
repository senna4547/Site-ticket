// site/public/dashboard/painel.js (Versão Simples com Uptime e Notificação)

// --- CONSTANTES ---
const MAX_UPTIME_DAYS = 4;
const MAX_UPTIME_MS = MAX_UPTIME_DAYS * 24 * 60 * 60 * 1000; // 4 dias em milissegundos

// --- VARIÁVEIS GLOBAIS DE ESTADO ---
let botUptimeMs = 0; // Tempo que o bot está ligado (retorna do backend)

// --- FUNÇÕES DE UTILIDADE ---

/**
 * Função para criar e exibir notificações no canto inferior direito.
 */
function showNotification(message, type = 'info') {
    const container = document.getElementById('notification-container');
    if (!container) return;

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    let iconClass = 'fas fa-info-circle';
    if (type === 'success') {
        iconClass = 'fas fa-check-circle';
    } else if (type === 'error') {
        iconClass = 'fas fa-exclamation-circle';
    } else if (type === 'warning') {
        iconClass = 'fas fa-exclamation-triangle';
    }

    notification.innerHTML = `<i class="${iconClass} notification-icon"></i><span>${message}</span>`;
    
    container.prepend(notification); 
    
    void notification.offsetWidth; 
    notification.classList.add('show');

    setTimeout(() => {
        notification.classList.remove('show');
        notification.addEventListener('transitionend', () => {
             if (notification.parentElement === container) {
                notification.remove();
             }
        });
    }, 5000);
}

/**
 * Função para construir a URL do avatar do Discord a partir do ID e Hash.
 */
function getAvatarUrl(userId, avatarHash) {
    if (!avatarHash) {
        return 'https://discord.com/assets/f2c9b4e349257e5e04e93d1917f68de2.svg'; 
    }
    const isAnimated = avatarHash.startsWith('a_');
    const format = isAnimated ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${userId}/${avatarHash}.${format}?size=128`;
}

/**
 * Função de espera (simula um sleep)
 */
const delay = ms => new Promise(res => setTimeout(res, ms));


/**
 * Formata milissegundos em Xd HH:MM:SS
 */
function formatTime(ms) {
    if (ms < 0) ms = 0;
    
    let seconds = Math.floor(ms / 1000);
    const days = Math.floor(seconds / (3600 * 24));
    seconds -= days * 3600 * 24;
    
    const hours = Math.floor(seconds / 3600);
    seconds -= hours * 3600;
    
    const minutes = Math.floor(seconds / 60);
    seconds -= minutes * 60;

    const d = String(days); // Sem padding no dia é mais comum, mas mantemos o formato original
    const h = String(hours).padStart(2, '0');
    const m = String(minutes).padStart(2, '0');
    const s = String(seconds).padStart(2, '0');
    
    return `${d}d ${h}:${m}:${s}`;
}

/**
 * Atualiza o tempo de atividade na tela.
 */
function updateUptimeDisplay() {
    const uptimeElement = document.getElementById('uptime-info');
    if (!uptimeElement) return;

    // 1. Atualiza o Uptime (Tempo Ligado)
    uptimeElement.textContent = `Tempo Ligado: ${formatTime(botUptimeMs)}`;
    
    // 2. Decrementa o Uptime (simula o tempo passando, já que o bot está ligado)
    if (botUptimeMs > 0) {
        botUptimeMs += 1000; 
    }
}


// --- FUNÇÕES DE API (Controle e Status) ---

/**
 * Atualiza os elementos visuais de status do bot.
 */
function updateStatusDisplay(status) {
    const statusElement = document.getElementById('bot-status-text');
    const botStatusIcon = document.getElementById('bot-status-icon');
    const lastActionElement = document.getElementById('last-action-time');
    
    if (!statusElement || !botStatusIcon || !lastActionElement) return;

    statusElement.textContent = status.status;
    lastActionElement.textContent = status.lastAction ? `Última Ação: ${status.lastAction}` : 'Nenhuma ação registrada.';

    botStatusIcon.className = '';
    botStatusIcon.classList.add('fas');
    
    if (status.status === 'Ligado' || status.status === 'Online') {
        botStatusIcon.classList.add('fa-check-circle', 'status-online');
    } else if (status.status === 'Desligado' || status.status === 'Offline') {
        botStatusIcon.classList.add('fa-times-circle', 'status-offline');
        // Se o bot está desligado, zera o contador de uptime localmente
        botUptimeMs = 0;
    } else if (status.status === 'Reiniciando' || status.status === 'Iniciando') {
        botStatusIcon.classList.add('fa-sync-alt', 'fa-spin', 'status-restarting');
        setTimeout(fetchBotStatus, 3500); 
    } else {
        botStatusIcon.classList.add('fa-question-circle', 'status-unknown');
    }
}

/**
 * Busca o status do bot na API.
 */
async function fetchBotStatus() {
     try {
        const response = await fetch('/api/bot/status');
        const data = await response.json();

        if (response.ok && data.success) {
            updateStatusDisplay(data.status); 
        } else {
             updateStatusDisplay({ status: 'Erro', lastAction: 'Falha ao carregar o status.' });
        }
    } catch (error) {
        console.error('Erro ao buscar status:', error);
        updateStatusDisplay({ status: 'Desconectado', lastAction: 'Erro de Conexão com a API.' });
    }
}

/**
 * Função para Ligar/Desligar/Reiniciar o bot.
 */
async function controlBot(action) {
     try {
        showNotification(`Solicitando ação: ${action}...`, 'info');
        
        const response = await fetch('/api/bot/control', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: action })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            showNotification(`Ação executada: ${data.status.status}. ${data.message || ''}`, 'success');
            
            // NOVO REQUISITO: Notificação de 4 dias ao ligar
            if (action === 'turnOn') {
                showNotification(`⚠️ **ATENÇÃO:** O seu bot será desligado automaticamente em ${MAX_UPTIME_DAYS} dias para manutenção de recursos.`, 'warning');
            }
            
        } else {
            const errorMessage = data.error || 'Falha desconhecida ao executar a ação.';
            showNotification(`Erro ao controlar: ${errorMessage}`, 'error');
        }
        fetchBotStatus();
        fetchBotInfo(); // Atualiza uptime
    } catch (error) {
        console.error(`Erro de conexão ao executar ${action}:`, error);
        showNotification('Erro de conexão com o servidor. Tente novamente.', 'error');
        fetchBotStatus();
    }
}

/**
 * Envia o novo token para o backend. (mantido)
 */
async function updateBotToken() {
    const tokenInput = document.getElementById('bot-token-input'); 
    const token = tokenInput.value.trim();
    
    if (!token) {
        showNotification('O campo de token não pode estar vazio.', 'error');
        return;
    }

    try {
        showNotification('Enviando token para atualização. Isso pode levar alguns segundos...', 'info');

        const response = await fetch('/api/bot/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: token })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            showNotification(data.message, 'success'); 
            tokenInput.type = 'password'; 
            tokenInput.value = ''; 
            fetchBotStatus(); 
        } else {
            const errorMessage = data.error || 'Falha desconhecida ao atualizar o token.';
            showNotification(`Erro: ${errorMessage}`, 'error');
            fetchBotStatus();
        }
    } catch (error) {
        console.error('Erro de conexão ao atualizar token:', error);
        showNotification('Erro de conexão com o servidor. Tente novamente.', 'error');
        fetchBotStatus();
    }
}

/**
 * Envia o GUILD_ID para o backend. (mantido)
 */
async function updateGuildId() {
    const guildIdInput = document.getElementById('guild-id-input'); 
    const guildId = guildIdInput.value.trim();

     if (!guildId) {
        showNotification('O campo de ID do Servidor não pode estar vazio.', 'error');
        return;
    }

    try {
        showNotification('Salvando ID do Servidor...', 'info');

        const response = await fetch('/api/bot/config', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ guildId: guildId }) 
        });

        const data = await response.json();

        if (response.ok && data.success) {
            showNotification(data.message, 'success'); 
        } else {
            const errorMessage = data.error || 'Falha desconhecida ao salvar o ID do Servidor.';
            showNotification(`Erro: ${errorMessage}`, 'error');
        }
    } catch (error) {
        console.error('Erro de conexão ao salvar GUILD ID:', error);
        showNotification('Erro de conexão com o servidor. Tente novamente.', 'error');
    }
}

/**
 * Busca a URL de convite com lógica de RETRY. (mantido)
 */
async function fetchInviteUrl() {
    const inviteContent = document.getElementById('invite-content');
    if (!inviteContent) return;

    const cardBody = inviteContent.querySelector('.card-body');
    const MAX_RETRIES = 5;
    const DELAY_MS = 2000; 

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        cardBody.innerHTML = `
            <div class="invite-bot-wrapper">
                <p class="loading-message">
                    <i class="fas fa-spinner fa-spin"></i> 
                    Buscando URL de Convite... (Tentativa ${attempt} de ${MAX_RETRIES})
                </p>
            </div>
        `;
        
        try {
            const response = await fetch('/api/bot/invite-url');
            const data = await response.json();

            if (response.ok && data.success && data.url) {
                const inviteUrl = data.url;
                cardBody.innerHTML = `
                    <div class="invite-bot-wrapper">
                        <p class="invite-text">Clique abaixo para adicionar o seu bot ao seu servidor do Discord.</p>
                        <a href="${inviteUrl}" target="_blank" class="btn-invite-bot">
                            <i class="fab fa-discord"></i> Adicionar Bot ao Servidor
                        </a>
                        <p class="invite-note">A URL foi gerada automaticamente pelo seu bot através do arquivo **url_generator.txt**.</p>
                    </div>
                `;
                showNotification('URL de convite carregada com sucesso!', 'success');
                return;
            
            } else if (response.status === 404 && attempt < MAX_RETRIES) {
                showNotification(`URL não encontrada na tentativa ${attempt}. Tentando novamente em ${DELAY_MS / 1000}s...`, 'warning');
                await delay(DELAY_MS);
                continue;
            
            } else {
                const errorMessage = data.error || 'Não foi possível obter a URL de convite após várias tentativas.';
                cardBody.innerHTML = `
                    <div class="invite-bot-wrapper">
                        <p class="error-message">
                            <i class="fas fa-exclamation-triangle"></i> 
                            ${errorMessage} 
                            <br> 
                            Verifique se o token foi configurado corretamente e se o arquivo **url_generator.txt** está sendo gerado.
                        </p>
                    </div>
                `;
                showNotification(errorMessage, 'error');
                return; 
            }

        } catch (error) {
             if (attempt < MAX_RETRIES) {
                await delay(DELAY_MS);
            } else {
                 cardBody.innerHTML = `
                     <div class="invite-bot-wrapper">
                        <p class="error-message">
                            <i class="fas fa-exclamation-triangle"></i> 
                            Erro de conexão com o servidor ao buscar a URL.
                        </p>
                    </div>
                `;
                showNotification('Erro de conexão com o servidor ao buscar a URL.', 'error');
                return;
            }
        }
    }
}


/**
 * Carrega o perfil do usuário na navbar e restaura o logout/dropdown. (mantido)
 */
async function loadUserProfile() {
    const profileDropdownContainer = document.querySelector('.profile-dropdown');
    
    profileDropdownContainer.innerHTML = '<i class="fas fa-user-circle profile-icon"></i>';
    
    try {
        const response = await fetch('/auth/user');
        const user = await response.json();
        
        if (user.isLoggedIn) {
            profileDropdownContainer.innerHTML = `
                <img src="${getAvatarUrl(user.id, user.avatar)}" alt="${user.username}" class="user-avatar-only" id="user-avatar-btn">
                <div class="user-dropdown" id="user-dropdown-menu">
                    <span class="username-display">Olá, ${user.username}!</span>
                    <a href="/">
                        <i class="fas fa-home"></i> Site Principal
                    </a>
                    <a href="/auth/logout" class="logout-link">
                        <i class="fas fa-sign-out-alt"></i> Sair
                    </a>
                </div>
            `;
            
            const avatarBtn = document.getElementById('user-avatar-btn');
            const dropdownMenu = document.getElementById('user-dropdown-menu');

            avatarBtn.addEventListener('click', (e) => {
                e.stopPropagation(); 
                dropdownMenu.classList.toggle('active');
                avatarBtn.classList.toggle('active');
            });
            
            document.addEventListener('click', (e) => {
                if (dropdownMenu.classList.contains('active') && !dropdownMenu.contains(e.target) && e.target !== avatarBtn) {
                    dropdownMenu.classList.remove('active');
                    avatarBtn.classList.remove('active');
                }
            });
        }
    } catch (e) {
        console.error("Erro ao carregar perfil:", e);
    }
}


/**
 * Busca o uptime do bot na API.
 * Rota que substitui a antiga /api/scheduler/countdown.
 */
async function fetchBotInfo() {
    try {
        // Sugestão de nova rota: /api/bot/uptime
        const response = await fetch('/api/bot/uptime'); 
        const data = await response.json();

        if (response.ok && data.success) {
            // O backend deve retornar o uptimeMs
            botUptimeMs = data.uptimeMs || 0; 
            updateUptimeDisplay(); 
        } else {
            document.getElementById('uptime-info').textContent = "Tempo Ligado: ERRO";
            console.error('Falha ao carregar informações do bot:', data.error);
        }
    } catch (error) {
        document.getElementById('uptime-info').textContent = "Tempo Ligado: ERRO";
    }
}


// --- INICIALIZAÇÃO E LISTENERS ---
function initializeDashboard() {
    loadUserProfile(); 
    fetchBotStatus(); 
    fetchBotInfo(); 
    
    // Polling de status (a cada 10 segundos)
    setInterval(fetchBotStatus, 10000); 
    
    // Atualiza o contador de uptime a cada 1 segundo (localmente)
    setInterval(updateUptimeDisplay, 1000); 

    // 1. Listener: Mostrar/Esconder Token (mantido)
    document.querySelector('.show-token')?.addEventListener('click', function() {
        const tokenInput = document.getElementById('bot-token-input');
        if (tokenInput.type === 'password') {
            tokenInput.type = 'text';
            this.classList.remove('fa-eye');
            this.classList.add('fa-eye-slash');
        } else {
            tokenInput.type = 'password';
            this.classList.remove('fa-eye-slash');
            this.classList.add('fa-eye');
        }
    });
    
    // 2. Listeners: Atualizar Token e GUILD_ID
    document.querySelector('.btn-update-token')?.addEventListener('click', updateBotToken);
    document.querySelector('.btn-update-guildid')?.addEventListener('click', updateGuildId); 
    
    // 3. Listeners: Controle de Bot
    document.getElementById('btn-restart')?.addEventListener('click', () => controlBot('restart'));
    document.getElementById('btn-turn-off')?.addEventListener('click', () => controlBot('turnOff'));
    document.getElementById('btn-turn-on')?.addEventListener('click', () => controlBot('turnOn'));

    // 4. Funcionalidade de Abas (Tabs) (mantido)
    document.querySelectorAll('.dashboard-tabs .tab-item').forEach(tab => {
        tab.addEventListener('click', function(e) {
            e.preventDefault();
            
            document.querySelectorAll('.dashboard-tabs .tab-item').forEach(item => item.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

            this.classList.add('active');
            const targetTab = this.getAttribute('data-tab');
            document.getElementById(targetTab + '-content').classList.add('active');
            
            if (targetTab === 'invite') {
                fetchInviteUrl();
            }
        });
    });

    if (document.querySelector('.tab-item.active')?.getAttribute('data-tab') === 'invite') {
        fetchInviteUrl();
    }
}

document.addEventListener('DOMContentLoaded', initializeDashboard);