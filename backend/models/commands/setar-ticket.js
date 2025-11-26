const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, PermissionsBitField } = require('discord.js');
const fs = require('fs');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setar-ticket')
        .setDescription('Envia o sistema de tickets com base no ID do painel.')
        .addStringOption(option =>
            option
                .setName('panel_id')
                .setDescription('ID do painel a ser setado')
                .setRequired(true)
        )
        .setDefaultMemberPermissions(PermissionsBitField.Flags.Administrator),
    async execute(interaction) {
        const panelId = interaction.options.getString('panel_id');
        const panels = JSON.parse(fs.readFileSync('./data/panels.json', 'utf8') || '[]');
        const panel = panels.find(p => p.id === panelId);

        if (!panel) {
            return interaction.reply({ content: `Painel com ID **${panelId}** não encontrado.`, flags: ['Ephemeral'] });
        }

        const config = JSON.parse(fs.readFileSync('./data/config.json', 'utf8') || '{}');
        const embed = new EmbedBuilder()
            .setTitle(panel.title)
            .setDescription(panel.description)
            .setColor(config.embedColor || '#0099ff');

        if (panel.banner) embed.setImage(panel.banner);

        let row;
        if (panel.type === 'botao') {
            row = new ActionRowBuilder().addComponents(
                panel.buttons.map(b => {
                    const button = new ButtonBuilder()
                        .setCustomId(b.customId)
                        .setLabel(b.label)
                        .setStyle(
                            typeof b.style === 'number'
                                ? b.style
                                : ButtonStyle[b.style] || ButtonStyle.Secondary
                        );
                    if (b.emoji) button.setEmoji(b.emoji);
                    return button;
                })
            );
        } else {
            const options = panel.options.map(o => ({
                label: o.label,
                value: o.value,
                description: o.description || undefined,
                emoji: o.emoji || undefined
            }));
            row = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('open_ticket_menu')
                    .setPlaceholder('Escolha uma opção')
                    .addOptions(options)
            );
        }

        try {
            const message = await interaction.channel.send({ embeds: [embed], components: [row] });
            panel.channelId = interaction.channel.id;
            panel.messageId = message.id;
            fs.writeFileSync('./data/panels.json', JSON.stringify(panels, null, 2));
            await interaction.reply({ content: `Sistema de tickets **${panelId}** enviado com sucesso!`, flags: ['Ephemeral'] });
        } catch (error) {
            console.error('Erro ao enviar sistema de tickets:', error);
            await interaction.reply({ content: 'Erro ao enviar o sistema de tickets.', flags: ['Ephemeral'] });
        }
    },
};
