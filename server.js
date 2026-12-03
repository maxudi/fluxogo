const express = require('express');
const nodemailer = require('nodemailer');

const app = express();
app.use(express.json());
app.use(express.static('.'));

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

app.post('/api/contato', async (req, res) => {
  try {
    const { name, phone, city, topic, message } = req.body || {};
    if (!name || !phone || !city || !message) {
      return res.status(400).json({ ok: false, error: 'Campos obrigatórios ausentes.' });
    }

    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: process.env.MAIL_TO || 'fluxogo@netminas.com',
      subject: `[Fluxo Go] ${topic || 'Contato'} - ${city}`,
      text: `Nome: ${name}\nTelefone/WhatsApp: ${phone}\nCidade/UF: ${city}\nAssunto: ${topic}\n\nMensagem:\n${message}`,
    });

    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: 'Falha ao enviar e-mail.' });
  }
});

app.listen(process.env.PORT || 3000);