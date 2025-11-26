const fs = require('fs');
const { EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getPanel, removeButton, removeOption, createPanel, deletePanel, updatePanelMessage } = require('./utils');

module.exports = (client) => {
    client.on('interactionCreate', async interaction => {
        if (!interaction.isButton() && !interaction.isStringSelectMenu()) return;

        const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
        const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
        const tickets = JSON.parse(fs.readFileSync('./data/tickets.json', 'utf8') || '[]');

        if (interaction.isButton()) {
            const buttonPanel = panels && Array.isArray(panels) ? panels.find(p => p.type === 'botao' && p.buttons && p.buttons.some(b => b.customId === interaction.customId)) : null;
            if (buttonPanel || interaction.customId === 'open_ticket' || interaction.customId.startsWith('open_ticket_')) {
                const modal = new ModalBuilder()
                    .setCustomId('ticket_modal')
                    .setTitle('Abrir Ticket 🎫');
                const reasonInput = new TextInputBuilder()
                    .setCustomId('reason')
                    .setLabel('Motivo do Ticket')
                    .setStyle(TextInputStyle.Paragraph);
                const row = new ActionRowBuilder().addComponents(reasonInput);
                modal.addComponents(row);
                await interaction.showModal(modal);
                return;
            } else if (interaction.customId === 'ticket_leave') {
                if (interaction.member.permissions.has('Administrator')) {
                    await interaction.reply({ content: 'Administradores não podem sair do ticket.', flags: ['Ephemeral'] });
                    return;
                }
                await interaction.channel.permissionOverwrites.edit(interaction.user.id, { ViewChannel: false });
                await interaction.reply({ content: 'Você saiu do ticket. <:1375926748683829368:1418986759894597754>', flags: ['Ephemeral'] });
            } else if (interaction.customId === 'ticket_close') {
                if (!config.allowUserClose && !interaction.member.roles.cache.has(config.staffRole)) {
                    await interaction.reply({ content: 'Você não tem permissão para fechar este ticket.', flags: ['Ephemeral'] });
                    return;
                }
                const modal = new ModalBuilder()
                    .setCustomId('close_ticket_modal')
                    .setTitle('Fechar Ticket 🗑️');
                const reasonInput = new TextInputBuilder()
                    .setCustomId('close_reason')
                    .setLabel('Motivo do Fechamento')
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'ticket_members') {
                const row = new ActionRowBuilder()
                    .addComponents(
                        new StringSelectMenuBuilder()
                            .setCustomId('members_menu')
                            .setPlaceholder('Selecione uma ação')
                            .addOptions([
                                { label: 'Notificar Staff', value: 'notify_staff', description: 'Notifica o usuário que reivindicou o ticket' },
                                { label: 'Adicionar Membro', value: 'add_member', description: 'Adiciona um membro ao ticket' },
                                { label: 'Remover Membro', value: 'remove_member', description: 'Remove um membro do ticket' }
                            ])
                    );
                await interaction.reply({ content: 'Painel de membros <:1375926729927032842:1418986653866922066>', components: [row], flags: ['Ephemeral'] });
            } else if (interaction.customId === 'ticket_staff') {
                const row = new ActionRowBuilder()
                    .addComponents(
                        new StringSelectMenuBuilder()
                            .setCustomId('staff_menu')
                            .setPlaceholder('Selecione uma ação')
                            .addOptions([
                                { label: 'Reivindicar Ticket', value: 'claim_ticket', description: 'Reivindica o ticket' },
                                { label: 'Notificar Usuário', value: 'notify_user', description: 'Notifica o usuário do ticket na DM' },
                                { label: 'Renomear Ticket', value: 'rename_ticket', description: 'Renomeia o canal do ticket' }
                            ])
                    );
                await interaction.reply({ content: 'Painel de staff <:1375926681591742604:1418986658249969926>', components: [row], flags: ['Ephemeral'] });
            } else if (interaction.customId === 'config_channels') {
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Canais')
                    .setDescription(
                        `Escolha uma opção para configurar os canais.\n\n` +
                        `**Canal de Logs**: ${config.logChannel ? `<#${config.logChannel}>` : 'Não configurado'}\n` +
                        `**Categoria de Tickets**: ${config.category ? `<#${config.category}>` : 'Não configurado'}\n` +
                        `**Cargo de Staff**: ${config.staffRole ? `<@&${config.staffRole}>` : 'Não configurado'}\n` +
                        `**Canal de Avaliação**: ${config.reviewChannel ? `<#${config.reviewChannel}>` : 'Não configurado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const row1 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('set_logs')
                            .setLabel('Logs')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008265395634177'),
                        new ButtonBuilder()
                            .setCustomId('set_category')
                            .setLabel('Categoria')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419007217625071616'),
                        new ButtonBuilder()
                            .setCustomId('set_staff_role')
                            .setLabel('Cargo Staff')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986658249969926')
                    );
                const row2 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('set_review_channel')
                            .setLabel('Avaliação')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987598373716278'),
                        new ButtonBuilder()
                            .setCustomId('delete_all_tickets')
                            .setLabel('Excluir Tickets')
                            .setStyle(ButtonStyle.Danger)
                            .setEmoji('1418986766387646495'),
                        new ButtonBuilder()
                            .setCustomId('config_back')
                            .setLabel('Voltar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987701067190292')
                    );
                await interaction.update({ embeds: [embed], components: [row1, row2], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'set_logs') {
                const modal = new ModalBuilder()
                    .setCustomId('set_logs')
                    .setTitle('Configurar Canal de Logs 📝');
                const logChannelInput = new TextInputBuilder()
                    .setCustomId('channel_id')
                    .setLabel('ID do Canal de Logs')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(logChannelInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_category') {
                const modal = new ModalBuilder()
                    .setCustomId('set_category')
                    .setTitle('Configurar Categoria de Tickets 📂');
                const categoryInput = new TextInputBuilder()
                    .setCustomId('channel_id')
                    .setLabel('ID da Categoria de Tickets')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(categoryInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_staff_role') {
                const modal = new ModalBuilder()
                    .setCustomId('set_staff_role')
                    .setTitle('Configurar Cargo de Staff 👮');
                const roleInput = new TextInputBuilder()
                    .setCustomId('role_id')
                    .setLabel('ID do Cargo de Staff')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(roleInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_review_channel') {
                const modal = new ModalBuilder()
                    .setCustomId('set_review_channel')
                    .setTitle('Configurar Canal de Avaliação ⭐');
                const reviewChannelInput = new TextInputBuilder()
                    .setCustomId('channel_id')
                    .setLabel('ID do Canal de Avaliação')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(reviewChannelInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'delete_all_tickets') {
                for (const ticket of tickets) {
                    if (ticket.status === 'open') {
                        const channel = await interaction.guild.channels.fetch(ticket.channel).catch(() => null);
                        if (channel) await channel.delete();
                    }
                }
                fs.writeFileSync('./data/tickets.json', JSON.stringify([], null, 2));
                await interaction.reply({ content: 'Todos os tickets foram fechados e logs excluídos. <:1375926670124515491:1418986766387646495>', flags: ['Ephemeral'] });
            } else if (interaction.customId === 'config_ticket') {
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Tickets 🎫')
                    .setDescription(
                        `Escolha uma opção para configurar os tickets.\n\n` +
                        `**Texto Pequeno**: ${config.ticketText || 'Não configurado'}\n` +
                        `**Banner do Ticket**: ${config.ticketBanner || 'Não configurado'}\n` +
                        `**Permissões de Anexos/Links**: ${config.allowAttachments ? 'Ativado' : 'Desativado'}\n` +
                        `**Máximo de Tickets por Usuário**: ${config.maxTickets || 'Não configurado'}\n` +
                        `**Permissão para Usuários Fecharem**: ${config.allowUserClose ? 'Ativado' : 'Desativado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const row1 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_txt')
                            .setLabel('Txt')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008265395634177'),
                        new ButtonBuilder()
                            .setCustomId('ticket_banner')
                            .setLabel('Banner')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008267018965063'),
                        new ButtonBuilder()
                            .setCustomId('ticket_attachments')
                            .setLabel('Anexos')
                            .setStyle(config.allowAttachments ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowAttachments ? '1418986837858324711' : '1418987482917113856')
                    );
                const row2 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_max')
                            .setLabel('Max. Ticket')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986652357099550'),
                        new ButtonBuilder()
                            .setCustomId('ticket_perm_close')
                            .setLabel('Perm Fechar')
                            .setStyle(config.allowUserClose ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowUserClose ? '1418986837858324711' : '1418987482917113856'),
                        new ButtonBuilder()
                            .setCustomId('config_back')
                            .setLabel('Voltar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987701067190292')
                    );
                await interaction.update({ embeds: [embed], components: [row1, row2], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'ticket_txt') {
                const modal = new ModalBuilder()
                    .setCustomId('ticket_txt')
                    .setTitle('Adicionar Texto Pequeno 📝');
                const textInput = new TextInputBuilder()
                    .setCustomId('text')
                    .setLabel('Texto Pequeno')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(textInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'ticket_banner') {
                const modal = new ModalBuilder()
                    .setCustomId('ticket_banner')
                    .setTitle('Adicionar Banner do Ticket 🖼️');
                const bannerInput = new TextInputBuilder()
                    .setCustomId('banner')
                    .setLabel('URL do Banner (qualquer imagem)')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(bannerInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'ticket_attachments') {
                config.allowAttachments = !config.allowAttachments;
                fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Tickets 🎫')
                    .setDescription(
                        `Escolha uma opção para configurar os tickets.\n\n` +
                        `**Texto Pequeno**: ${config.ticketText || 'Não configurado'}\n` +
                        `**Banner do Ticket**: ${config.ticketBanner || 'Não configurado'}\n` +
                        `**Permissões de Anexos/Links**: ${config.allowAttachments ? 'Ativado' : 'Desativado'}\n` +
                        `**Máximo de Tickets por Usuário**: ${config.maxTickets || 'Não configurado'}\n` +
                        `**Permissão para Usuários Fecharem**: ${config.allowUserClose ? 'Ativado' : 'Desativado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const row1 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_txt')
                            .setLabel('Txt')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008265395634177'),
                        new ButtonBuilder()
                            .setCustomId('ticket_banner')
                            .setLabel('Banner')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008267018965063'),
                        new ButtonBuilder()
                            .setCustomId('ticket_attachments')
                            .setLabel('Anexos')
                            .setStyle(config.allowAttachments ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowAttachments ? '1418986837858324711' : '1418987482917113856')
                    );
                const row2 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_max')
                            .setLabel('Max. Ticket')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986652357099550'),
                        new ButtonBuilder()
                            .setCustomId('ticket_perm_close')
                            .setLabel('Perm Fechar')
                            .setStyle(config.allowUserClose ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowUserClose ? '1418986837858324711' : '1418987482917113856'),
                        new ButtonBuilder()
                            .setCustomId('config_back')
                            .setLabel('Voltar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987701067190292')
                    );
                await interaction.update({ embeds: [embed], components: [row1, row2], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'ticket_perm_close') {
                config.allowUserClose = !config.allowUserClose;
                fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Tickets 🎫')
                    .setDescription(
                        `Escolha uma opção para configurar os tickets.\n\n` +
                        `**Texto Pequeno**: ${config.ticketText || 'Não configurado'}\n` +
                        `**Banner do Ticket**: ${config.ticketBanner || 'Não configurado'}\n` +
                        `**Permissões de Anexos/Links**: ${config.allowAttachments ? 'Ativado' : 'Desativado'}\n` +
                        `**Máximo de Tickets por Usuário**: ${config.maxTickets || 'Não configurado'}\n` +
                        `**Permissão para Usuários Fecharem**: ${config.allowUserClose ? 'Ativado' : 'Desativado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const row1 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_txt')
                            .setLabel('Txt')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008265395634177'),
                        new ButtonBuilder()
                            .setCustomId('ticket_banner')
                            .setLabel('Banner')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008267018965063'),
                        new ButtonBuilder()
                            .setCustomId('ticket_attachments')
                            .setLabel('Anexos')
                            .setStyle(config.allowAttachments ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowAttachments ? '1418986837858324711' : '1418987482917113856')
                    );
                const row2 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('ticket_max')
                            .setLabel('Max. Ticket')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986652357099550'),
                        new ButtonBuilder()
                            .setCustomId('ticket_perm_close')
                            .setLabel('Perm Fechar')
                            .setStyle(config.allowUserClose ? ButtonStyle.Success : ButtonStyle.Secondary)
                            .setEmoji(config.allowUserClose ? '1418986837858324711' : '1418987482917113856'),
                        new ButtonBuilder()
                            .setCustomId('config_back')
                            .setLabel('Voltar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987701067190292')
                    );
                await interaction.update({ embeds: [embed], components: [row1, row2], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'config_customize') {
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Personalização 🛠️')
                    .setDescription(
                        `Escolha uma opção para personalizar.\n\n` +
                        `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                        `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                        `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                        `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                        `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const row1 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('set_color')
                            .setLabel('Cor')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987598373716278'),
                        new ButtonBuilder()
                            .setCustomId('set_name')
                            .setLabel('Nome do Bot')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986658249969926'),
                        new ButtonBuilder()
                            .setCustomId('set_avatar')
                            .setLabel('Avatar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008267018965063'),
                        new ButtonBuilder()
                            .setCustomId('set_bot_banner')
                            .setLabel('Banner')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419008267018965063')
                    );
                const row2 = new ActionRowBuilder()
                    .addComponents(
                        new StringSelectMenuBuilder()
                            .setCustomId('set_status')
                            .setPlaceholder('Selecione o status do bot')
                            .addOptions([
                                { label: 'Online', value: 'online', description: 'Bot aparece como online' },
                                { label: 'Ausente', value: 'idle', description: 'Bot aparece como ausente' },
                                { label: 'Não Perturbar', value: 'dnd', description: 'Bot aparece como não perturbar' },
                                { label: 'Invisível', value: 'invisible', description: 'Bot aparece como invisível' }
                            ])
                    );
                const row3 = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('config_back')
                            .setLabel('Voltar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987701067190292')
                    );
                await interaction.update({ embeds: [embed], components: [row1, row2, row3], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'set_color') {
                const modal = new ModalBuilder()
                    .setCustomId('set_color')
                    .setTitle('Configurar Cor dos Embeds 🎨');
                const colorInput = new TextInputBuilder()
                    .setCustomId('color')
                    .setLabel('Cor em Hex (ex: #0099ff)')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(colorInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_name') {
                const modal = new ModalBuilder()
                    .setCustomId('set_name')
                    .setTitle('Configurar Nome do Bot 🤖');
                const nameInput = new TextInputBuilder()
                    .setCustomId('name')
                    .setLabel('Nome do Bot')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_avatar') {
                const modal = new ModalBuilder()
                    .setCustomId('set_avatar')
                    .setTitle('Configurar Avatar do Bot 🖼️');
                const avatarInput = new TextInputBuilder()
                    .setCustomId('avatar')
                    .setLabel('URL do Avatar')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(avatarInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'set_bot_banner') {
                const modal = new ModalBuilder()
                    .setCustomId('set_bot_banner')
                    .setTitle('Configurar Banner do Bot 🖼️');
                const bannerInput = new TextInputBuilder()
                    .setCustomId('banner')
                    .setLabel('URL do Banner')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(bannerInput));
                await interaction.showModal(modal);
            } else if (interaction.customId === 'config_back') {
                const embed = new EmbedBuilder()
                    .setTitle('Configuração de Tickets 🎫')
                    .setDescription(
                        `Escolha uma opção para configurar.\n\n` +
                        `**Canal de Logs**: ${config.logChannel ? `<#${config.logChannel}>` : 'Não configurado'}\n` +
                        `**Categoria de Tickets**: ${config.category ? `<#${config.category}>` : 'Não configurado'}\n` +
                        `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                        `**Nome do Bot**: ${config.botName || 'Não configurado'}`
                    )
                    .setColor(config.embedColor || '#0099ff');
                const buttonRow = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('config_channels')
                            .setLabel('Canais')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1419007217625071616'),
                        new ButtonBuilder()
                            .setCustomId('config_ticket')
                            .setLabel('Ticket')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418986652357099550'),
                        new ButtonBuilder()
                            .setCustomId('config_customize')
                            .setLabel('Personalizar')
                            .setStyle(ButtonStyle.Secondary)
                            .setEmoji('1418987598373716278')
                    );
                const panelOptions = panels.length > 0 
                    ? panels.map(panel => ({
                        label: `ID: ${panel.id} (${panel.type === 'botao' ? 'Botão' : 'Menu'})`,
                        value: panel.id
                    }))
                    : [{ label: 'Nenhum painel disponível', value: 'none', description: 'Crie um painel primeiro' }];
                const panelRow = new ActionRowBuilder()
                    .addComponents(
                        new StringSelectMenuBuilder()
                            .setCustomId('select_panel')
                            .setPlaceholder('Selecione um painel para configurar')
                            .addOptions(panelOptions)
                    );
                await interaction.update({ embeds: [embed], components: [buttonRow, panelRow], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':add')) {
                const panelId = interaction.customId.split(':')[1];
                const panel = getPanel(panelId);
                if (!panel) {
                    await interaction.update({ content: 'Painel não encontrado.', components: [], embeds: [], flags: ['Ephemeral'] });
                    return;
                }
                const modal = new ModalBuilder()
                            .setCustomId(`modal:addbtn:${panelId}`)
                            .setTitle('Adicionar Botão');
                        const label = new TextInputBuilder()
                            .setCustomId('label')
                            .setLabel('Label')
                            .setStyle(TextInputStyle.Short)
                            .setRequired(true);
                        const customId = new TextInputBuilder()
                            .setCustomId('customId')
                            .setLabel('Custom ID (único)')
                            .setStyle(TextInputStyle.Short)
                            .setRequired(true);
                        const style = new TextInputBuilder()
                            .setCustomId('style')
                            .setLabel('Estilo (1-4)')
                            .setStyle(TextInputStyle.Short)
                            .setRequired(true);
                        const emoji = new TextInputBuilder()
                            .setCustomId('emoji')
                            .setLabel('Emoji (opcional)')
                            .setStyle(TextInputStyle.Short)
                            .setRequired(false);
                        modal.addComponents(
                            new ActionRowBuilder().addComponents(label),
                            new ActionRowBuilder().addComponents(customId),
                            new ActionRowBuilder().addComponents(style),
                            new ActionRowBuilder().addComponents(emoji)
                        );
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':rmv')) {
                const panelId = interaction.customId.split(':')[1];
                const panel = getPanel(panelId);
                if (!panel) {
                    await interaction.update({ content: 'Painel não encontrado.', components: [], embeds: [], flags: ['Ephemeral'] });
                    return;
                }
                const options = panel.type === 'botao' 
                    ? panel.buttons.map(b => ({ label: b.label, value: b.customId }))
                    : panel.options.map(o => ({ label: o.label, value: o.value }));
                if (options.length === 0) {
                    await interaction.update({ content: `Nenhum ${panel.type === 'botao' ? 'botão' : 'opção'} disponível para remover.`, components: [], embeds: [], flags: ['Ephemeral'] });
                    return;
                }
                const row = new ActionRowBuilder()
                    .addComponents(
                        new StringSelectMenuBuilder()
                            .setCustomId(`rmv${panel.type === 'botao' ? 'btn' : 'opt'}:${panelId}`)
                            .setPlaceholder(`Selecione um ${panel.type === 'botao' ? 'botão' : 'opção'} para remover`)
                            .addOptions(options)
                    );
                await interaction.update({ content: null, components: [row], embeds: [], flags: ['Ephemeral'] });
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':set_title')) {
                const panelId = interaction.customId.split(':')[1];
                const modal = new ModalBuilder()
                    .setCustomId(`modal:set_title:${panelId}`)
                    .setTitle('Configurar Título do Painel 📝');
                const titleInput = new TextInputBuilder()
                    .setCustomId('title')
                    .setLabel('Título do Painel')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(titleInput));
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':set_description')) {
                const panelId = interaction.customId.split(':')[1];
                const modal = new ModalBuilder()
                    .setCustomId(`modal:set_description:${panelId}`)
                    .setTitle('Configurar Descrição do Painel 📜');
                const descriptionInput = new TextInputBuilder()
                    .setCustomId('description')
                    .setLabel('Descrição do Painel')
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(descriptionInput));
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':set_footer')) {
                const panelId = interaction.customId.split(':')[1];
                const modal = new ModalBuilder()
                    .setCustomId(`modal:set_footer:${panelId}`)
                    .setTitle('Configurar Rodapé do Painel 🖌️');
                const footerInput = new TextInputBuilder()
                    .setCustomId('footer')
                    .setLabel('Rodapé do Painel')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true);
                modal.addComponents(new ActionRowBuilder().addComponents(footerInput));
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':set_banner')) {
                const panelId = interaction.customId.split(':')[1];
                const modal = new ModalBuilder()
                    .setCustomId(`modal:set_banner:${panelId}`)
                    .setTitle('Configurar Banner do Painel 🖼️');
                const bannerInput = new TextInputBuilder()
                    .setCustomId('banner')
                    .setLabel('URL do Banner (imagem)')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(bannerInput));
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':set_thumbnail')) {
                const panelId = interaction.customId.split(':')[1];
                const modal = new ModalBuilder()
                    .setCustomId(`modal:set_thumbnail:${panelId}`)
                    .setTitle('Configurar Thumbnail do Painel 🖼️');
                const thumbnailInput = new TextInputBuilder()
                    .setCustomId('thumbnail')
                    .setLabel('URL da Thumbnail (imagem)')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(thumbnailInput));
                await interaction.showModal(modal);
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':delete_panel')) {
                const panelId = interaction.customId.split(':')[1];
                try {
                    await deletePanel(client, panelId);
                    await interaction.update({ content: `Painel **${panelId}** excluído. <:1375926670124515491:1418986766387646495>`, components: [], embeds: [], flags: ['Ephemeral'] });
                } catch (e) {
                    await interaction.update({ content: `Erro ao excluir painel: ${e.message}`, components: [], embeds: [], flags: ['Ephemeral'] });
                }
            } else if (interaction.customId.startsWith('cfg:') && interaction.customId.includes(':close')) {
                return interaction.update({ content: 'Fechado. <:1375926670124515491:1418986766387646495>', components: [], embeds: [], flags: ['Ephemeral'] });
            } else if (interaction.customId.startsWith('rate_')) {
                const rating = interaction.customId.split('_')[1];
                const ticketId = interaction.customId.split('_')[2];
                const modal = new ModalBuilder()
                    .setCustomId(`review_modal_${rating}_${ticketId}`)
                    .setTitle('Deixe sua Avaliação ⭐');
                const textInput = new TextInputBuilder()
                    .setCustomId('review_text')
                    .setLabel('Seu comentário')
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(false);
                modal.addComponents(new ActionRowBuilder().addComponents(textInput));
                await interaction.showModal(modal);
            }
        } else if (interaction.isStringSelectMenu()) {
            if (interaction.customId === 'open_ticket_menu') {
                const modal = new ModalBuilder()
                    .setCustomId('ticket_modal')
                    .setTitle('Abrir Ticket 🎫');
                const reasonInput = new TextInputBuilder()
                    .setCustomId('reason')
                    .setLabel('Motivo do Ticket')
                    .setStyle(TextInputStyle.Paragraph);
                const row = new ActionRowBuilder().addComponents(reasonInput);
                modal.addComponents(row);
                await interaction.showModal(modal);
                return;
            } else if (interaction.customId === 'select_panel') {
                const panelId = interaction.values[0];
                if (panelId === 'none') {
                    await interaction.update({ content: 'Nenhum painel disponível.', components: [], embeds: [], flags: ['Ephemeral'] });
                    return;
                }
                const panel = getPanel(panelId);
                if (!panel) {
                    await interaction.update({ content: 'Painel não encontrado.', components: [], embeds: [], flags: ['Ephemeral'] });
                    return;
                }

                const embed = new EmbedBuilder()
                    .setTitle(`Configuração do Painel ${panelId}`)
                    .setDescription(
                        `Tipo: ${panel.type === 'botao' ? 'Botão' : 'Menu'}\n` +
                        `**Título**: ${panel.title || 'Não configurado'}\n` +
                        `**Descrição**: ${panel.description || 'Não configurado'}\n` +
                        `**Rodapé**: ${panel.footer || 'Não configurado'}\n` +
                        `**Banner**: ${panel.banner || 'Não configurado'}\n` +
                        `**Thumbnail**: ${panel.thumbnail || 'Não configurado'}\n` +
                        `Configure o painel abaixo.`
                    )
                    .setColor(config.embedColor || '#0099ff');

                const row1 = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:add`)
                        .setLabel(panel.type === 'botao' ? 'Adicionar Botão' : 'Adicionar Opção')
                        .setStyle(ButtonStyle.Success)
                        .setEmoji('1418986757260574841'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:rmv`)
                        .setLabel(panel.type === 'botao' ? 'Remover Botão' : 'Remover Opção')
                        .setStyle(ButtonStyle.Danger)
                        .setEmoji('1418986834792546485'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:set_title`)
                        .setLabel('Título')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1419008265395634177'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:set_description`)
                        .setLabel('Descrição')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1419008265395634177'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:set_footer`)
                        .setLabel('Rodapé')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1418987598373716278')
                );
                const row2 = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:set_banner`)
                        .setLabel('Banner')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1419008267018965063'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:set_thumbnail`)
                        .setLabel('Thumbnail')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1419008267018965063'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:delete_panel`)
                        .setLabel('Excluir')
                        .setStyle(ButtonStyle.Danger)
                        .setEmoji('1418986766387646495'),
                    new ButtonBuilder()
                        .setCustomId(`cfg:${panelId}:close`)
                        .setLabel('Fechar')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('1418986766387646495')
                );

                await interaction.update({ embeds: [embed], components: [row1, row2], content: null, flags: ['Ephemeral'] });
            } else if (interaction.customId === 'members_menu') {
                const ticket = tickets.find(t => t.channel === interaction.channel.id);
                if (!ticket) {
                    await interaction.reply({ content: 'Ticket não encontrado.', flags: ['Ephemeral'] });
                    return;
                }
                if (interaction.values[0] === 'notify_staff') {
                    if (!ticket.claimed) {
                        await interaction.reply({ content: 'Nenhum usuário reivindicou este ticket.', flags: ['Ephemeral'] });
                        return;
                    }
                    try {
                        const staffUser = await client.users.fetch(ticket.claimed).catch(() => null);
                        if (!staffUser) throw new Error('Staff não encontrado');
                        const dmRow = new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Ir ao Ticket').setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${interaction.guild.id}/${ticket.channel}`));
                        await staffUser.send({ content: `Olá! O ticket #${ticket.id} que você reivindicou precisa de atenção.`, components: [dmRow] });
                        await interaction.reply({ content: `Staff <@${ticket.claimed}> notificado via DM. <:1375926681591742604:1418986658249969926>`, flags: ['Ephemeral'] });
                    } catch (e) {
                        await interaction.reply({ content: `Erro ao notificar staff: ${e.message}`, flags: ['Ephemeral'] });
                    }
                } else if (interaction.values[0] === 'add_member') {
                    const modal = new ModalBuilder()
                        .setCustomId('add_member_modal')
                        .setTitle('Adicionar Membro ➕');
                    const memberInput = new TextInputBuilder()
                        .setCustomId('member_id')
                        .setLabel('ID do Membro')
                        .setStyle(TextInputStyle.Short)
                        .setRequired(true);
                    modal.addComponents(new ActionRowBuilder().addComponents(memberInput));
                    await interaction.showModal(modal);
                } else if (interaction.values[0] === 'remove_member') {
                    const modal = new ModalBuilder()
                        .setCustomId('remove_member_modal')
                        .setTitle('Remover Membro ➖');
                    const memberInput = new TextInputBuilder()
                        .setCustomId('member_id')
                        .setLabel('ID do Membro')
                        .setStyle(TextInputStyle.Short)
                        .setRequired(true);
                    modal.addComponents(new ActionRowBuilder().addComponents(memberInput));
                    await interaction.showModal(modal);
                }
            } else if (interaction.customId === 'set_status') {
                const status = interaction.values[0];
                try {
                    await client.user.setPresence({ status });
                    config.botStatus = status;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Personalização 🛠️')
                        .setDescription(
                            `Escolha uma opção para personalizar.\n\n` +
                            `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                            `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                            `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                            `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                            `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                        )
                        .setColor(config.embedColor || '#0099ff');
                    const row1 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_color')
                                .setLabel('Cor')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1418987598373716278'),
                            new ButtonBuilder()
                                .setCustomId('set_name')
                                .setLabel('Nome do Bot')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1418986658249969926'),
                            new ButtonBuilder()
                                .setCustomId('set_avatar')
                                .setLabel('Avatar')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1419008267018965063'),
                            new ButtonBuilder()
                                .setCustomId('set_bot_banner')
                                .setLabel('Banner')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1419008267018965063')
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new StringSelectMenuBuilder()
                                .setCustomId('set_status')
                                .setPlaceholder('Selecione o status do bot')
                                .addOptions([
                                    { label: 'Online', value: 'online', description: 'Bot aparece como online' },
                                    { label: 'Ausente', value: 'idle', description: 'Bot aparece como ausente' },
                                    { label: 'Não Perturbar', value: 'dnd', description: 'Bot aparece como não perturbar' },
                                    { label: 'Invisível', value: 'invisible', description: 'Bot aparece como invisível' }
                                ])
                        );
                    const row3 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('config_back')
                                .setLabel('Voltar')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1418987701067190292')
                        );
                    await interaction.update({ content: `Status do bot configurado: ${status}.`, embeds: [embed], components: [row1, row2, row3], flags: ['Ephemeral'] });
                } catch (error) {
                    await interaction.reply({ content: `Erro ao definir status do bot: ${error.message}`, flags: ['Ephemeral'] });
                }
            } else if (interaction.customId.startsWith('rmvbtn:')) {
                const panelId = interaction.customId.split(':')[1];
                const customId = interaction.values[0];
                try {
                    await removeButton(client, panelId, customId);
                    await interaction.update({ content: `Botão **${customId}** removido. <:1378418552184246302:1418986834792546485>`, components: [], embeds: [], flags: ['Ephemeral'] });
                } catch (e) {
                    await interaction.update({ content: `Erro: ${e.message}`, components: [], embeds: [], flags: ['Ephemeral'] });
                }
            } else if (interaction.customId.startsWith('rmvopt:')) {
                const panelId = interaction.customId.split(':')[1];
                const value = interaction.values[0];
                try {
                    await removeOption(client, panelId, value);
                    await interaction.update({ content: `Opção **${value}** removida. <:1378418552184246302:1418986834792546485>`, components: [], embeds: [], flags: ['Ephemeral'] });
                } catch (e) {
                    await interaction.update({ content: `Erro: ${e.message}`, components: [], embeds: [], flags: ['Ephemeral'] });
                }
            }
        }
    });
};
