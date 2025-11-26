const fs = require('fs');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, StringSelectMenuBuilder } = require('discord.js');
const { upsertButton, upsertOption, updatePanelMessage } = require('./utils');

module.exports = (client) => {
    client.on('interactionCreate', async interaction => {
        try {
            if (!interaction.isModalSubmit() && !interaction.isStringSelectMenu() && !interaction.isButton()) return;

            const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
            const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
            const tickets = JSON.parse(fs.readFileSync('./data/tickets.json', 'utf8') || '[]');

            if (interaction.isModalSubmit()) {
                if (interaction.customId === 'ticket_modal') {
                    const reason = interaction.fields.getTextInputValue('reason');
                    const ticketId = Date.now().toString();
                    const user = interaction.user;

                    if (config.maxTickets) {
                        const userTickets = tickets.filter(t => t.user === user.id && t.status === 'open').length;
                        if (userTickets >= config.maxTickets) {
                            await interaction.reply({ content: `Você atingiu o limite de ${config.maxTickets} tickets abertos.`, ephemeral: true });
                            return;
                        }
                    }

                    const ticketChannel = await interaction.guild.channels.create({
                        name: `${user.username}-${user.id}`,
                        type: 0,
                        parent: config.category || null,
                        permissionOverwrites: [
                            { id: interaction.guild.id, deny: ['ViewChannel'] },
                            { id: user.id, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', ...(config.allowAttachments ? ['AttachFiles', 'EmbedLinks'] : [])] },
                            { id: interaction.guild.roles.everyone, deny: ['ViewChannel'] },
                            ...(config.staffRole ? [{ id: config.staffRole, allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory', 'AttachFiles', 'EmbedLinks'] }] : []),
                        ],
                    });

                    const ticketData = { 
                        id: ticketId, 
                        user: user.id, 
                        reason, 
                        status: 'open', 
                        channel: ticketChannel.id, 
                        guildId: interaction.guild.id, 
                        claimed: null, 
                        closeReason: null,
                        createdAt: new Date().toISOString(),
                        closedAt: null,
                        closedBy: null
                    };
                    tickets.push(ticketData);
                    fs.writeFileSync('./data/tickets.json', JSON.stringify(tickets, null, 2));

                    const embed = new EmbedBuilder()
                        .setTitle(`Ticket #${ticketId}`)
                        .setDescription(`\`✅\` - Olá <@${user.id}>, seja bem-vindo(a) ao ticket criado.\n**Motivo**: \`${reason}\`${config.ticketText ? `\n-# ${config.ticketText}` : ''}`)
                        .setColor(config.embedColor || '#0099ff');
                    if (config.ticketBanner) embed.setImage(config.ticketBanner);
                    const buttonStyle = config.buttonStyle || 'Secondary';
                    const row = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('ticket_leave')
                                .setLabel('Sair')
                                .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                .setEmoji('1418986759894597754'),
                            new ButtonBuilder()
                                .setCustomId('ticket_close')
                                .setLabel('Fechar')
                                .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                .setEmoji('1418986766387646495'),
                            new ButtonBuilder()
                                .setCustomId('ticket_members')
                                .setLabel('Painel Membros')
                                .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                .setEmoji('1418986653866922066'),
                            new ButtonBuilder()
                                .setCustomId('ticket_staff')
                                .setLabel('Painel Staff')
                                .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                .setEmoji('1418986658249969926')
                        );
                    const ticketMessage = await ticketChannel.send({ embeds: [embed], components: [row] });

                    ticketData.message = ticketMessage.id;
                    fs.writeFileSync('./data/tickets.json', JSON.stringify(tickets, null, 2));

                    if (config.logChannel) {
                        const logChannel = await interaction.guild.channels.fetch(config.logChannel).catch(() => null);
                        if (logChannel) {
                            const logEmbed = new EmbedBuilder()
                                .setTitle(`Ticket Criado #${ticketId}`)
                                .setDescription(`**Usuário**: <@${user.id}>\n**Motivo**: \`${reason}\`\n**Canal**: ${ticketChannel}`)
                                .setColor(config.embedColor || '#0099ff');
                            await logChannel.send({ embeds: [logEmbed] });
                        }
                    }

                    await interaction.reply({ content: `Ticket criado!`, components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Ir ao Ticket').setStyle(ButtonStyle.Link).setURL(`https://discord.com/channels/${interaction.guild.id}/${ticketChannel.id}`))], ephemeral: true });
                } else if (interaction.customId === 'close_ticket_modal') {
                    const closeReason = interaction.fields.getTextInputValue('close_reason');
                    const ticket = tickets.find(t => t.channel === interaction.channel.id);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }
                    ticket.status = 'closed';
                    ticket.closeReason = closeReason;
                    ticket.closedAt = new Date().toISOString();
                    ticket.closedBy = interaction.user.id;
                    fs.writeFileSync('./data/tickets.json', JSON.stringify(tickets, null, 2));

                    await interaction.reply({ content: 'Ticket fechado.', ephemeral: true });

                    try {
                        const user = await client.users.fetch(ticket.user);
                        const closureEmbed = new EmbedBuilder()
                            .setTitle(`Ticket Fechado #${ticket.id}`)
                            .setDescription(
                                `<@${ticket.user}> seu atendimento foi encerrado.\n\n` +
                                `**Detalhes do Encerramento**:\n` +
                                `**Data de Abertura**: ${new Date(ticket.createdAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}\n` +
                                `**Data de Fechamento**: ${new Date(ticket.closedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}\n` +
                                `**Responsável pelo Atendimento**: ${ticket.claimed ? `<@${ticket.claimed}>` : 'Nenhum'}\n` +
                                `**Encerrado por**: <@${ticket.closedBy}>\n` +
                                `**Motivo do Encerramento**: ${ticket.closeReason}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        await user.send({ embeds: [closureEmbed] });
                    } catch (error) {
                        console.error(`Erro ao enviar embed de fechamento para o DM: ${error.message}`);
                    }

                    try {
                        const user = await client.users.fetch(ticket.user);
                        const reviewEmbed = new EmbedBuilder()
                            .setTitle('Avalie seu Atendimento')
                            .setDescription(`<@${ticket.user}>, como foi seu atendimento?\nSua avaliação é muito importante para que passemos mais credibilidade em nosso servidor.`)
                            .setColor(config.embedColor || '#0099ff');
                        const reviewRow = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId(`review_ticket_${ticket.id}`)
                                    .setLabel('Avaliar')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        await user.send({ embeds: [reviewEmbed], components: [reviewRow] });
                    } catch (error) {
                        console.error(`Erro ao enviar DM de avaliação: ${error.message}`);
                    }

                    if (config.logChannel) {
                        const logChannel = await interaction.guild.channels.fetch(config.logChannel).catch(() => null);
                        if (logChannel) {
                            const logEmbed = new EmbedBuilder()
                                .setTitle(`Ticket Fechado #${ticket.id}`)
                                .setDescription(`**Usuário**: <@${ticket.user}>\n**Motivo do Fechamento**: \`${closeReason}\``)
                                .setColor(config.embedColor || '#0099ff');
                            await logChannel.send({ embeds: [logEmbed] });
                        }
                    }

                    await interaction.channel.delete().catch(error => {
                        console.error(`Erro ao deletar canal do ticket: ${error.message}`);
                    });
                } else if (interaction.customId.startsWith('review_modal_')) {
                    await interaction.deferReply({ ephemeral: true });
                    const ticketId = interaction.customId.split('_')[2];
                    const rating = interaction.fields.getTextInputValue('rating');
                    const comment = interaction.fields.getTextInputValue('comment') || 'Não fornecido';
                    const ticket = tickets.find(t => t.id === ticketId);
                    if (!ticket) {
                        await interaction.editReply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }

                    const parsedRating = parseInt(rating);
                    if (isNaN(parsedRating) || parsedRating < 0 || parsedRating > 10) {
                        await interaction.editReply({ content: 'Por favor, insira uma nota válida entre 0 e 10.', ephemeral: true });
                        return;
                    }

                    const reviewRow = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId(`review_ticket_${ticket.id}`)
                                .setLabel('Avaliar')
                                .setStyle(ButtonStyle.Secondary)
                                .setDisabled(true)
                        );

                    if (config.reviewChannel) {
                        try {
                            const guild = await client.guilds.fetch(ticket.guildId);
                            const reviewChannel = await guild.channels.fetch(config.reviewChannel).catch(() => null);
                            const user = await client.users.fetch(ticket.user).catch(() => null);
                            if (reviewChannel) {
                                const stars = '⭐'.repeat(parsedRating);
                                const reviewEmbed = new EmbedBuilder()
                                    .setTitle(`Avaliação do Ticket #${ticketId}`)
                                    .setDescription(
                                        `**Avaliado por**:\n<@${ticket.user}>\n` +
                                        `**Atendente**:\n${ticket.claimed ? `<@${ticket.claimed}>` : 'Nenhum'}\n` +
                                        `**Nota**:\n${parsedRating}/10\n${stars}\n` +
                                        `**Comentário**:\n${comment}`
                                    )
                                    .setColor(config.embedColor || '#0099ff')
                                    .setThumbnail(user ? user.displayAvatarURL({ dynamic: true }) : null);
                                await reviewChannel.send({ embeds: [reviewEmbed] });
                            }
                        } catch (error) {
                            console.error(`Erro ao enviar avaliação: ${error.message}`);
                        }
                    }

                    try {
                        await interaction.message.edit({ components: [reviewRow] });
                        await interaction.editReply({ content: 'Obrigado pela avaliação!', ephemeral: true });
                    } catch (error) {
                        console.error(`Erro ao atualizar mensagem: ${error.message}`);
                        await interaction.editReply({ content: 'Obrigado pela avaliação!', ephemeral: true });
                    }
                } else if (interaction.customId === 'add_member_modal') {
                    const memberId = interaction.fields.getTextInputValue('member_id');
                    try {
                        const member = await interaction.guild.members.fetch(memberId);
                        await interaction.channel.permissionOverwrites.edit(memberId, {
                            ViewChannel: true,
                            SendMessages: true,
                            ReadMessageHistory: true,
                            ...(config.allowAttachments ? ['AttachFiles', 'EmbedLinks'] : [])
                        });
                        await interaction.reply({ content: `Membro <@${memberId}> adicionado ao ticket. <:1375926700147478670:1418986757260574841>`, ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: 'ID de membro inválido.', ephemeral: true });
                    }
                } else if (interaction.customId === 'remove_member_modal') {
                    const memberId = interaction.fields.getTextInputValue('member_id');
                    try {
                        await interaction.channel.permissionOverwrites.edit(memberId, { ViewChannel: false });
                        await interaction.reply({ content: `Membro <@${memberId}> removido do ticket. <:1378418552184246302:1418986834792546485>`, ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: 'ID de membro inválido.', ephemeral: true });
                    }
                } else if (interaction.customId === 'set_logs') {
                    const logChannelId = interaction.fields.getTextInputValue('channel_id');
                    if (logChannelId) config.logChannel = logChannelId;
                    else delete config.logChannel;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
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
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_category')
                                .setLabel('Categoria')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_staff_role')
                                .setLabel('Cargo Staff')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_review_channel')
                                .setLabel('Avaliação')
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Canal de logs configurado.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'set_category') {
                    const categoryId = interaction.fields.getTextInputValue('channel_id');
                    if (categoryId) config.category = categoryId;
                    else delete config.category;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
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
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_category')
                                .setLabel('Categoria')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_staff_role')
                                .setLabel('Cargo Staff')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_review_channel')
                                .setLabel('Avaliação')
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Categoria de tickets configurada.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'set_staff_role') {
                    const staffRoleId = interaction.fields.getTextInputValue('role_id');
                    try {
                        const role = await interaction.guild.roles.fetch(staffRoleId);
                        config.staffRole = staffRoleId;
                        fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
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
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_category')
                                    .setLabel('Categoria')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_staff_role')
                                    .setLabel('Cargo Staff')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row2 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_review_channel')
                                    .setLabel('Avaliação')
                                    .setStyle(ButtonStyle.Secondary),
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
                        await interaction.update({ content: `Cargo de staff configurado: ${role.name}`, embeds: [embed], components: [row1, row2], ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: 'ID de cargo inválido.', ephemeral: true });
                    }
                } else if (interaction.customId === 'set_review_channel') {
                    const reviewChannelId = interaction.fields.getTextInputValue('channel_id');
                    if (reviewChannelId) config.reviewChannel = reviewChannelId;
                    else delete config.reviewChannel;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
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
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_category')
                                .setLabel('Categoria')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_staff_role')
                                .setLabel('Cargo Staff')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_review_channel')
                                .setLabel('Avaliação')
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Canal de avaliação configurado.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'ticket_txt') {
                    const text = interaction.fields.getTextInputValue('text');
                    if (text) config.ticketText = text;
                    else delete config.ticketText;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Tickets')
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
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Texto pequeno configurado.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'ticket_banner') {
                    const banner = interaction.fields.getTextInputValue('banner');
                    if (banner) config.ticketBanner = banner;
                    else delete config.ticketBanner;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Tickets')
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
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Banner do ticket configurado.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'ticket_max') {
                    const maxTickets = interaction.fields.getTextInputValue('max_tickets');
                    const parsedMax = parseInt(maxTickets);
                    if (isNaN(parsedMax) || parsedMax < 0) {
                        await interaction.reply({ content: 'Por favor, insira um número válido.', ephemeral: true });
                        return;
                    }
                    if (parsedMax === 0) delete config.maxTickets;
                    else config.maxTickets = parsedMax;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Tickets')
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
                                .setStyle(ButtonStyle.Secondary),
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
                    await interaction.update({ content: `Máximo de tickets configurado.`, embeds: [embed], components: [row1, row2], ephemeral: true });
                } else if (interaction.customId === 'set_color') {
                    const color = interaction.fields.getTextInputValue('color');
                    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
                        await interaction.reply({ content: 'Por favor, insira uma cor válida em formato hexadecimal (ex: #0099ff).', ephemeral: true });
                        return;
                    }
                    config.embedColor = color;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Personalização')
                        .setDescription(
                            `Escolha uma opção para personalizar.\n\n` +
                            `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                            `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                            `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                            `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                            `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                            `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                        )
                        .setColor(config.embedColor || '#0099ff');
                    const row1 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_color')
                                .setLabel('Cor')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_name')
                                .setLabel('Nome do Bot')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_avatar')
                                .setLabel('Avatar')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_bot_banner')
                                .setLabel('Banner')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1419008267018965063'),
                            new ButtonBuilder()
                                .setCustomId('set_button_color')
                                .setLabel('Cor dos Botões')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row3 = new ActionRowBuilder()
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
                    const row4 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('config_back')
                                .setLabel('Voltar')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1418987701067190292')
                        );
                    await interaction.update({ content: `Cor dos embeds configurada: ${color}.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                } else if (interaction.customId === 'set_name') {
                    const name = interaction.fields.getTextInputValue('name');
                    try {
                        await client.user.setUsername(name);
                        config.botName = name;
                        fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                        const embed = new EmbedBuilder()
                            .setTitle('Configuração de Personalização')
                            .setDescription(
                                `Escolha uma opção para personalizar.\n\n` +
                                `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                                `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                                `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                                `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                                `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                                `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        const row1 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_color')
                                    .setLabel('Cor')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_name')
                                    .setLabel('Nome do Bot')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_avatar')
                                    .setLabel('Avatar')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row2 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_bot_banner')
                                    .setLabel('Banner')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1419008267018965063'),
                                new ButtonBuilder()
                                    .setCustomId('set_button_color')
                                    .setLabel('Cor dos Botões')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row3 = new ActionRowBuilder()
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
                        const row4 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('config_back')
                                    .setLabel('Voltar')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1418987701067190292')
                            );
                        await interaction.update({ content: `Nome do bot configurado: ${name}.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: `Erro ao definir nome do bot: ${error.message}`, ephemeral: true });
                    }
                } else if (interaction.customId === 'set_avatar') {
                    const avatar = interaction.fields.getTextInputValue('avatar');
                    try {
                        if (avatar) await client.user.setAvatar(avatar);
                        if (avatar) config.botAvatar = avatar;
                        else delete config.botAvatar;
                        fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                        const embed = new EmbedBuilder()
                            .setTitle('Configuração de Personalização')
                            .setDescription(
                                `Escolha uma opção para personalizar.\n\n` +
                                `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                                `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                                `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                                `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                                `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                                `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        const row1 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_color')
                                    .setLabel('Cor')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_name')
                                    .setLabel('Nome do Bot')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_avatar')
                                    .setLabel('Avatar')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row2 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_bot_banner')
                                    .setLabel('Banner')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1419008267018965063'),
                                new ButtonBuilder()
                                    .setCustomId('set_button_color')
                                    .setLabel('Cor dos Botões')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row3 = new ActionRowBuilder()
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
                        const row4 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('config_back')
                                    .setLabel('Voltar')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1418987701067190292')
                            );
                        await interaction.update({ content: `Avatar do bot configurado.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: `Erro ao definir avatar do bot: ${error.message}`, ephemeral: true });
                    }
                } else if (interaction.customId === 'set_bot_banner') {
                    const banner = interaction.fields.getTextInputValue('banner');
                    try {
                        if (banner) config.botBanner = banner;
                        else delete config.botBanner;
                        fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                        const embed = new EmbedBuilder()
                            .setTitle('Configuração de Personalização')
                            .setDescription(
                                `Escolha uma opção para personalizar.\n\n` +
                                `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                                `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                                `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                                `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                                `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                                `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        const row1 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_color')
                                    .setLabel('Cor')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_name')
                                    .setLabel('Nome do Bot')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_avatar')
                                    .setLabel('Avatar')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row2 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_bot_banner')
                                    .setLabel('Banner')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1419008267018965063'),
                                new ButtonBuilder()
                                    .setCustomId('set_button_color')
                                    .setLabel('Cor dos Botões')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row3 = new ActionRowBuilder()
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
                        const row4 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('config_back')
                                    .setLabel('Voltar')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1418987701067190292')
                            );
                        await interaction.update({ content: `Banner do bot configurado.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: `Erro ao definir banner do bot: ${error.message}`, ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:addbtn:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const label = interaction.fields.getTextInputValue('label');
                    const customId = interaction.fields.getTextInputValue('customId');
                    const styleStr = interaction.fields.getTextInputValue('style');
                    const emoji = interaction.fields.getTextInputValue('emoji') || null;

                    if (!['1', '2', '3', '4'].includes(styleStr)) {
                        await interaction.update({ content: 'Estilo deve ser 1 (Primário), 2 (Secundário), 3 (Sucesso) ou 4 (Perigo).', components: [], embeds: [], ephemeral: true });
                        return;
                    }

                    const styleMap = {
                        '1': ButtonStyle.Primary,
                        '2': ButtonStyle.Secondary,
                        '3': ButtonStyle.Success,
                        '4': ButtonStyle.Danger
                    };
                    const style = styleMap[styleStr] ?? ButtonStyle.Secondary;

                    try {
                        await upsertButton(client, panelId, { label, customId: `open_ticket_${customId}`, style, emoji });
                        await interaction.update({ content: `Botão **${label}** adicionado ao painel ${panelId}. <:1375926700147478670:1418986757260574841>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao adicionar botão: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:addopt:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const label = interaction.fields.getTextInputValue('label');
                    const value = interaction.fields.getTextInputValue('value');
                    const description = interaction.fields.getTextInputValue('description') || null;
                    const emoji = interaction.fields.getTextInputValue('emoji') || null;
                    try {
                        await upsertOption(client, panelId, { label, value, description, emoji });
                        await interaction.update({ content: `Opção **${label}** adicionada ao painel ${panelId}. <:1375926700147478670:1418986757260574841>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao adicionar opção: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:set_title:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const title = interaction.fields.getTextInputValue('title');
                    try {
                        const panel = panels.find(p => p.id === panelId);
                        if (!panel) throw new Error('Painel não encontrado');
                        panel.title = title;
                        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
                        await updatePanelMessage(client, panelId);
                        await interaction.update({ content: `Título do painel ${panelId} atualizado.`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao atualizar título: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:set_description:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const description = interaction.fields.getTextInputValue('description');
                    try {
                        const panel = panels.find(p => p.id === panelId);
                        if (!panel) throw new Error('Painel não encontrado');
                        panel.description = description;
                        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
                        await updatePanelMessage(client, panelId);
                        await interaction.update({ content: `Descrição do painel ${panelId} atualizada.`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao atualizar descrição: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:set_footer:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const footer = interaction.fields.getTextInputValue('footer');
                    try {
                        const panel = panels.find(p => p.id === panelId);
                        if (!panel) throw new Error('Painel não encontrado');
                        panel.footer = footer;
                        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
                        await updatePanelMessage(client, panelId);
                        await interaction.update({ content: `Rodapé do painel ${panelId} atualizado.`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao atualizar rodapé: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:set_banner:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const banner = interaction.fields.getTextInputValue('banner') || null;
                    try {
                        const panel = panels.find(p => p.id === panelId);
                        if (!panel) throw new Error('Painel não encontrado');
                        panel.banner = banner;
                        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
                        await updatePanelMessage(client, panelId);
                        await interaction.update({ content: `Banner do painel ${panelId} atualizado. <:1378541150662823966:1419008267018965063>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao atualizar banner: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('modal:set_thumbnail:')) {
                    const panelId = interaction.customId.split(':')[2];
                    const thumbnail = interaction.fields.getTextInputValue('thumbnail') || null;
                    try {
                        const panel = panels.find(p => p.id === panelId);
                        if (!panel) throw new Error('Painel não encontrado');
                        panel.thumbnail = thumbnail;
                        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
                        await updatePanelMessage(client, panelId);
                        await interaction.update({ content: `Thumbnail do painel ${panelId} atualizada. <:1378541150662823966:1419008267018965063>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro ao atualizar thumbnail: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId === 'rename_ticket_modal') {
                    const ticket = tickets.find(t => t.channel === interaction.channel.id);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }
                    const newName = interaction.fields.getTextInputValue('ticket_name');
                    try {
                        await interaction.channel.setName(newName);
                        await interaction.reply({ content: `Ticket renomeado para ${newName}.`, ephemeral: true });
                        if (config.logChannel) {
                            const logChannel = await interaction.guild.channels.fetch(config.logChannel).catch(() => null);
                            if (logChannel) {
                                const logEmbed = new EmbedBuilder()
                                    .setTitle(`Ticket Renomeado #${ticket.id}`)
                                    .setDescription(`**Novo Nome**: ${newName}\n**Renomeado por**: <@${interaction.user.id}>`)
                                    .setColor(config.embedColor || '#0099ff');
                                await logChannel.send({ embeds: [logEmbed] });
                            }
                        }
                    } catch (error) {
                        await interaction.reply({ content: `Erro ao renomear ticket: ${error.message}`, ephemeral: true });
                    }
                }
            } else if (interaction.isButton()) {
                if (interaction.customId.startsWith('review_ticket_')) {
                    const ticketId = interaction.customId.split('_')[2];
                    const ticket = tickets.find(t => t.id === ticketId);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }

                    const modal = new ModalBuilder()
                        .setCustomId(`review_modal_${ticket.id}`)
                        .setTitle('Avaliar Atendimento');
                    const ratingInput = new TextInputBuilder()
                        .setCustomId('rating')
                        .setLabel('Nota (0 a 10)')
                        .setStyle(TextInputStyle.Short)
                        .setPlaceholder('Insira uma nota de 0 a 10')
                        .setRequired(true);
                    const commentInput = new TextInputBuilder()
                        .setCustomId('comment')
                        .setLabel('Comentário (opcional)')
                        .setStyle(TextInputStyle.Paragraph)
                        .setPlaceholder('Deixe seu comentário sobre o atendimento')
                        .setRequired(false);
                    modal.addComponents(
                        new ActionRowBuilder().addComponents(ratingInput),
                        new ActionRowBuilder().addComponents(commentInput)
                    );
                    await interaction.showModal(modal);
                } else if (interaction.customId === 'ticket_staff') {
                    if (!interaction.member.roles.cache.has(config.staffRole) && !interaction.member.permissions.has('Administrator')) {
                        await interaction.reply({ content: 'Você não tem permissão para acessar o painel de staff.', ephemeral: true });
                        return;
                    }
                    const ticket = tickets.find(t => t.channel === interaction.channel.id);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }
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
                    await interaction.reply({ content: 'Painel de staff <:1375926681591742604:1418986658249969926>', components: [row], ephemeral: true });
                } else if (interaction.customId === 'set_button_color') {
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Cor dos Botões')
                        .setDescription('Selecione o estilo de cor para os botões dos tickets.')
                        .setColor(config.embedColor || '#0099ff');
                    const row = new ActionRowBuilder()
                        .addComponents(
                            new StringSelectMenuBuilder()
                                .setCustomId('set_button_style')
                                .setPlaceholder('Selecione o estilo dos botões')
                                .addOptions([
                                    { label: 'Azul (Primário)', value: 'Primary', description: 'Botões azuis' },
                                    { label: 'Cinza (Secundário)', value: 'Secondary', description: 'Botões cinza' },
                                    { label: 'Verde (Sucesso)', value: 'Success', description: 'Botões verdes' },
                                    { label: 'Vermelho (Perigo)', value: 'Danger', description: 'Botões vermelhos' }
                                ])
                        );
                    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
                }
            } else if (interaction.isStringSelectMenu()) {
                if (interaction.customId === 'staff_menu') {
                    const ticket = tickets.find(t => t.channel === interaction.channel.id);
                    if (!ticket) {
                        await interaction.reply({ content: 'Ticket não encontrado.', ephemeral: true });
                        return;
                    }
                    if (interaction.values[0] === 'claim_ticket') {
                        if (!interaction.member.roles.cache.has(config.staffRole) && !interaction.member.permissions.has('Administrator')) {
                            await interaction.reply({ content: 'Você não tem permissão para reivindicar tickets.', ephemeral: true });
                            return;
                        }
                        if (ticket.claimed) {
                            await interaction.reply({ content: `Este ticket já foi reivindicado por <@${ticket.claimed}>.`, ephemeral: true });
                            return;
                        }
                        ticket.claimed = interaction.user.id;
                        fs.writeFileSync('./data/tickets.json', JSON.stringify(tickets, null, 2));
                        const embed = new EmbedBuilder()
                            .setTitle(`Ticket #${ticket.id}`)
                            .setDescription(
                                `\`✅\` - Olá <@${ticket.user}>, seja bem-vindo(a) ao ticket criado.\n` +
                                `**Motivo**: \`${ticket.reason}\`\n` +
                                `**Reivindicado por**: <@${ticket.claimed}>${config.ticketText ? `\n-# ${config.ticketText}` : ''}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        if (config.ticketBanner) embed.setImage(config.ticketBanner);
                        const buttonStyle = config.buttonStyle || 'Secondary';
                        const row = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('ticket_leave')
                                    .setLabel('Sair')
                                    .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                    .setEmoji('1418986759894597754'),
                                new ButtonBuilder()
                                    .setCustomId('ticket_close')
                                    .setLabel('Fechar')
                                    .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                    .setEmoji('1418986766387646495'),
                                new ButtonBuilder()
                                    .setCustomId('ticket_members')
                                    .setLabel('Painel Membros')
                                    .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                    .setEmoji('1418986653866922066'),
                                new ButtonBuilder()
                                    .setCustomId('ticket_staff')
                                    .setLabel('Painel Staff')
                                    .setStyle(buttonStyle === 'Primary' ? ButtonStyle.Primary : buttonStyle === 'Success' ? ButtonStyle.Success : buttonStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                    .setEmoji('1418986658249969926')
                            );
                        const message = await interaction.channel.messages.fetch(ticket.message);
                        await message.edit({ embeds: [embed], components: [row] });
                        await interaction.reply({ content: `Ticket reivindicado por você.`, ephemeral: true });

                        try {
                            const user = await client.users.fetch(ticket.user);
                            const claimEmbed = new EmbedBuilder()
                                .setTitle(`Ticket Reivindicado #${ticket.id}`)
                                .setDescription(`Seu ticket #${ticket.id} foi reivindicado por <@${ticket.claimed}>.`)
                                .setColor(config.embedColor || '#0099ff');
                            const claimRow = new ActionRowBuilder()
                                .addComponents(
                                    new ButtonBuilder()
                                        .setLabel('Ir ao Ticket')
                                        .setStyle(ButtonStyle.Link)
                                        .setURL(`https://discord.com/channels/${interaction.guild.id}/${ticket.channel}`)
                                );
                            await user.send({ embeds: [claimEmbed], components: [claimRow] });
                        } catch (error) {
                            console.error(`Erro ao enviar notificação de reivindicação ao DM: ${error.message}`);
                        }

                        if (config.logChannel) {
                            const logChannel = await interaction.guild.channels.fetch(config.logChannel).catch(() => null);
                            if (logChannel) {
                                const logEmbed = new EmbedBuilder()
                                    .setTitle(`Ticket Reivindicado #${ticket.id}`)
                                    .setDescription(`**Usuário**: <@${ticket.user}>\n**Reivindicado por**: <@${ticket.claimed}>`)
                                    .setColor(config.embedColor || '#0099ff');
                                await logChannel.send({ embeds: [logEmbed] });
                            }
                        }
                    } else if (interaction.values[0] === 'notify_user') {
                        try {
                            const user = await client.users.fetch(ticket.user);
                            const notifyEmbed = new EmbedBuilder()
                                .setTitle(`Notificação do Ticket #${ticket.id}`)
                                .setDescription(`Olá! Seu ticket #${ticket.id} precisa de sua atenção.`)
                                .setColor(config.embedColor || '#0099ff');
                            const dmRow = new ActionRowBuilder()
                                .addComponents(
                                    new ButtonBuilder()
                                        .setLabel('Ir ao Ticket')
                                        .setStyle(ButtonStyle.Link)
                                        .setURL(`https://discord.com/channels/${interaction.guild.id}/${ticket.channel}`)
                                );
                            await user.send({ embeds: [notifyEmbed], components: [dmRow] });
                            await interaction.reply({ content: `Usuário <@${ticket.user}> notificado via DM.`, ephemeral: true });
                        } catch (error) {
                            await interaction.reply({ content: `Erro ao notificar usuário: ${error.message}`, ephemeral: true });
                        }
                    } else if (interaction.values[0] === 'rename_ticket') {
                        const modal = new ModalBuilder()
                            .setCustomId('rename_ticket_modal')
                            .setTitle('Renomear Ticket');
                        const nameInput = new TextInputBuilder()
                            .setCustomId('ticket_name')
                            .setLabel('Novo Nome do Ticket')
                            .setStyle(TextInputStyle.Short)
                            .setRequired(true);
                        modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
                        await interaction.showModal(modal);
                    }
                } else if (interaction.customId === 'set_status') {
                    const status = interaction.values[0];
                    try {
                        await client.user.setPresence({ status });
                        config.botStatus = status;
                        fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                        const embed = new EmbedBuilder()
                            .setTitle('Configuração de Personalização')
                            .setDescription(
                                `Escolha uma opção para personalizar.\n\n` +
                                `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                                `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                                `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                                `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                                `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                                `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                            )
                            .setColor(config.embedColor || '#0099ff');
                        const row1 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_color')
                                    .setLabel('Cor')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_name')
                                    .setLabel('Nome do Bot')
                                    .setStyle(ButtonStyle.Secondary),
                                new ButtonBuilder()
                                    .setCustomId('set_avatar')
                                    .setLabel('Avatar')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row2 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('set_bot_banner')
                                    .setLabel('Banner')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1419008267018965063'),
                                new ButtonBuilder()
                                    .setCustomId('set_button_color')
                                    .setLabel('Cor dos Botões')
                                    .setStyle(ButtonStyle.Secondary)
                            );
                        const row3 = new ActionRowBuilder()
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
                        const row4 = new ActionRowBuilder()
                            .addComponents(
                                new ButtonBuilder()
                                    .setCustomId('config_back')
                                    .setLabel('Voltar')
                                    .setStyle(ButtonStyle.Secondary)
                                    .setEmoji('1418987701067190292')
                            );
                        await interaction.update({ content: `Status do bot configurado: ${status}.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                    } catch (error) {
                        await interaction.reply({ content: `Erro ao definir status do bot: ${error.message}`, ephemeral: true });
                    }
                } else if (interaction.customId === 'set_button_style') {
                    const selectedStyle = interaction.values[0];
                    config.buttonStyle = selectedStyle;
                    fs.writeFileSync('./data/config.json', JSON.stringify(config, null, 2));
                    const embed = new EmbedBuilder()
                        .setTitle('Configuração de Personalização')
                        .setDescription(
                            `Escolha uma opção para personalizar.\n\n` +
                            `**Cor dos Embeds**: ${config.embedColor || '#0099ff'}\n` +
                            `**Nome do Bot**: ${config.botName || 'Não configurado'}\n` +
                            `**Avatar do Bot**: ${config.botAvatar || 'Não configurado'}\n` +
                            `**Banner do Bot**: ${config.botBanner || 'Não configurado'}\n` +
                            `**Estilo dos Botões**: ${config.buttonStyle || 'Não configurado'}\n` +
                            `**Atividade do Bot**: ${config.botStatus || 'Não configurado'}`
                        )
                        .setColor(config.embedColor || '#0099ff');
                    const row1 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_color')
                                .setLabel('Cor')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_name')
                                .setLabel('Nome do Bot')
                                .setStyle(ButtonStyle.Secondary),
                            new ButtonBuilder()
                                .setCustomId('set_avatar')
                                .setLabel('Avatar')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row2 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('set_bot_banner')
                                .setLabel('Banner')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1419008267018965063'),
                            new ButtonBuilder()
                                .setCustomId('set_button_color')
                                .setLabel('Cor dos Botões')
                                .setStyle(ButtonStyle.Secondary)
                        );
                    const row3 = new ActionRowBuilder()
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
                    const row4 = new ActionRowBuilder()
                        .addComponents(
                            new ButtonBuilder()
                                .setCustomId('config_back')
                                .setLabel('Voltar')
                                .setStyle(ButtonStyle.Secondary)
                                .setEmoji('1418987701067190292')
                        );
                    await interaction.update({ content: `Estilo dos botões configurado: ${selectedStyle}.`, embeds: [embed], components: [row1, row2, row3, row4], ephemeral: true });
                    for (const t of tickets.filter(t => t.status === 'open')) {
                        try {
                            const channel = await interaction.guild.channels.fetch(t.channel).catch(() => null);
                            if (channel) {
                                const message = await channel.messages.fetch(t.message).catch(() => null);
                                if (message) {
                                    const updatedRow = new ActionRowBuilder()
                                        .addComponents(
                                            new ButtonBuilder()
                                                .setCustomId('ticket_leave')
                                                .setLabel('Sair')
                                                .setStyle(selectedStyle === 'Primary' ? ButtonStyle.Primary : selectedStyle === 'Success' ? ButtonStyle.Success : selectedStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                                .setEmoji('1418986759894597754'),
                                            new ButtonBuilder()
                                                .setCustomId('ticket_close')
                                                .setLabel('Fechar')
                                                .setStyle(selectedStyle === 'Primary' ? ButtonStyle.Primary : selectedStyle === 'Success' ? ButtonStyle.Success : selectedStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                                .setEmoji('1418986766387646495'),
                                            new ButtonBuilder()
                                                .setCustomId('ticket_members')
                                                .setLabel('Painel Membros')
                                                .setStyle(selectedStyle === 'Primary' ? ButtonStyle.Primary : selectedStyle === 'Success' ? ButtonStyle.Success : selectedStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                                .setEmoji('1418986653866922066'),
                                            new ButtonBuilder()
                                                .setCustomId('ticket_staff')
                                                .setLabel('Painel Staff')
                                                .setStyle(selectedStyle === 'Primary' ? ButtonStyle.Primary : selectedStyle === 'Success' ? ButtonStyle.Success : selectedStyle === 'Danger' ? ButtonStyle.Danger : ButtonStyle.Secondary)
                                                .setEmoji('1418986658249969926')
                                        );
                                    await message.edit({ components: [updatedRow] });
                                }
                            }
                        } catch (error) {
                            console.error(`Erro ao atualizar estilo de botões em ticket #${t.id}: ${error.message}`);
                        }
                    }
                } else if (interaction.customId.startsWith('rmvbtn:')) {
                    const panelId = interaction.customId.split(':')[1];
                    const customId = interaction.values[0];
                    try {
                        await removeButton(client, panelId, customId);
                        await interaction.update({ content: `Botão **${customId}** removido. <:1378418552184246302:1418986834792546485>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                } else if (interaction.customId.startsWith('rmvopt:')) {
                    const panelId = interaction.customId.split(':')[1];
                    const value = interaction.values[0];
                    try {
                        await removeOption(client, panelId, value);
                        await interaction.update({ content: `Opção **${value}** removida. <:1378418552184246302:1418986834792546485>`, components: [], embeds: [], ephemeral: true });
                    } catch (e) {
                        await interaction.update({ content: `Erro: ${e.message}`, components: [], embeds: [], ephemeral: true });
                    }
                }
            }
        } catch (error) {
            console.error(`Erro no manipulador de interações: ${error.message}`);
            if (!interaction.replied && !interaction.deferred) {
                await interaction.reply({ content: 'Ocorreu um erro ao processar sua solicitação. Tente novamente mais tarde.', ephemeral: true }).catch(err => {
                    console.error(`Erro ao enviar resposta de erro: ${err.message}`);
                });
            }
        }
    });
};