const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, StringSelectMenuBuilder, ButtonStyle } = require('discord.js');
const fs = require('fs');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('ticket')
        .setDescription('Cria um painel de tickets.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        .addStringOption(option =>
            option.setName('id')
                .setDescription('ID único do painel')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('botao_menu')
                .setDescription('Escolha entre botão ou menu')
                .setRequired(true)
                .addChoices(
                    { name: 'Botão', value: 'botao' },
                    { name: 'Menu', value: 'menu' }
                ))
        .addStringOption(option =>
            option.setName('title')
                .setDescription('Título do painel')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('description')
                .setDescription('Descrição do painel')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('footer')
                .setDescription('Rodapé do painel')
                .setRequired(false))
        .addStringOption(option =>
            option.setName('banner')
                .setDescription('URL do banner do painel')
                .setRequired(false)),
    async execute(interaction) {
        const panelId = interaction.options.getString('id');
        const type = interaction.options.getString('botao_menu');
        const title = interaction.options.getString('title') || 'Sistema de Tickets';
        const description = interaction.options.getString('description') || 'Clique abaixo para abrir um ticket.';
        const footer = interaction.options.getString('footer') || null;
        const banner = interaction.options.getString('banner') || null;

        const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
        if (panels.some(p => p.id === panelId)) {
            return interaction.reply({ content: 'Já existe um painel com este ID.', flags: ['Ephemeral'] });
        }

        const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
        const embed = new EmbedBuilder()
            .setTitle(title)
            .setDescription(description)
            .setColor(config.embedColor || '#0099ff');
        if (banner) embed.setImage(banner);
        if (footer) embed.setFooter({ text: footer });

        let row;
        if (type === 'botao') {
            row = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId('open_ticket')
                    .setLabel('Abrir Ticket')
                    .setStyle(ButtonStyle.Primary)
            );
        } else {
            row = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('open_ticket_menu')
                    .setPlaceholder('Escolha uma opção')
                    .addOptions([
                        { label: 'Padrão', value: 'default', description: 'Opção padrão para abrir ticket' }
                    ])
            );
        }

        const message = await interaction.channel.send({ embeds: [embed], components: [row] });
        panels.push({
            id: panelId,
            type,
            title,
            description,
            footer,
            banner,
            channelId: interaction.channel.id,
            messageId: message.id,
            buttons: type === 'botao' ? [{ label: 'Abrir Ticket', customId: 'open_ticket', style: ButtonStyle.Primary }] : [],
            options: type === 'menu' ? [{ label: 'Padrão', value: 'default', description: 'Opção padrão para abrir ticket' }] : []
        });
        fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));

        await interaction.reply({ content: `Painel **${panelId}** criado com sucesso!`, flags: ['Ephemeral'] });
    }
};