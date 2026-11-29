import express from 'express';
import pino from 'pino';
import sharp from 'sharp';
import {
  default as makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  downloadMediaMessage
} from '@whiskeysockets/baileys';
import fs from 'node:fs';
import path from 'node:path';

const PORT = process.env.PORT || 3000;
const PHONE_NUMBER = (process.env.PHONE_NUMBER || '').replace(/\D/g, '');
const AUTH_DIR = './auth_info';
const logger = pino({ level: 'silent' });

// Small health endpoint so the cloud host can see that the process is running.
const app = express();
app.get('/', (_req, res) => res.status(200).send('WhatsApp Audio Sticker Bot is running.'));
app.listen(PORT, '0.0.0.0', () => console.log(`Health server listening on ${PORT}`));

const pendingImages = new Map();
let sock;
let starting = false;

async function startBot() {
  if (starting) return;
  starting = true;

  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    sock = makeWASocket({
      auth: state,
      logger,
      printQRInTerminal: false,
      browser: ['Audio Sticker Bot', 'Chrome', '1.0.0'],
      markOnlineOnConnect: false,
      syncFullHistory: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async ({ connection, lastDisconnect }) => {
      if (connection === 'open') {
        console.log('WhatsApp connected. Send !menu to the bot.');
        starting = false;
      }

      if (connection === 'close') {
        starting = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;

        if (statusCode === DisconnectReason.loggedOut) {
          console.log('Session logged out. Remove auth_info and pair again.');
          return;
        }

        console.log('Connection closed. Reconnecting in 5 seconds...');
        setTimeout(startBot, 5000);
      }

      // Pairing code is shown only on the first login.
      if (!state.creds.registered && PHONE_NUMBER && connection !== 'open') {
        try {
          await new Promise(resolve => setTimeout(resolve, 1500));
          const code = await sock.requestPairingCode(PHONE_NUMBER);
          console.log(`PAIRING CODE: ${code}`);
          console.log('Enter this code in WhatsApp > Linked devices > Link a device > Link with phone number.');
        } catch (err) {
          console.log('Could not create pairing code:', err.message);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;

      for (const msg of messages) {
        try {
          if (!msg.message || msg.key.fromMe) continue;
          const jid = msg.key.remoteJid;
          if (!jid || jid === 'status@broadcast') continue;

          const content = msg.message;
          const text =
            content.conversation ||
            content.extendedTextMessage?.text ||
            content.imageMessage?.caption ||
            '';

          const command = text.trim().toLowerCase();

          if (command === '!menu' || command === '!help') {
            await sock.sendMessage(jid, {
              text:
                '*BOT STIKER AUDIO*\\n\\n' +
                '1. Kirim gambar sebagai foto (bukan dokumen).\\n' +
                '2. Setelah bot membalas, kirim file audio.\\n' +
                '3. Bot mengirim stiker dan audio secara berurutan.\\n\\n' +
                'Perintah: !menu atau !batal\\n' +
                'Catatan: stiker WhatsApp tidak bisa memutar suara sendiri.'
            }, { quoted: msg });
            continue;
          }

          if (command === '!batal') {
            pendingImages.delete(jid);
            await sock.sendMessage(jid, { text: 'Proses dibatalkan.' }, { quoted: msg });
            continue;
          }

          if (content.imageMessage) {
            const imageBuffer = await downloadMediaMessage(
              msg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage }
            );

            const webp = await sharp(imageBuffer)
              .rotate()
              .resize(512, 512, {
                fit: 'contain',
                background: { r: 0, g: 0, b: 0, alpha: 0 }
              })
              .webp({ quality: 72, effort: 5 })
              .toBuffer();

            pendingImages.set(jid, { webp, time: Date.now() });
            await sock.sendMessage(jid, {
              text: 'Gambar diterima. Sekarang kirim file audio (MP3, M4A, OGG, atau audio WhatsApp).'
            }, { quoted: msg });
            continue;
          }

          const audioMessage = content.audioMessage;
          if (audioMessage) {
            const pending = pendingImages.get(jid);
            if (!pending) {
              await sock.sendMessage(jid, {
                text: 'Kirim gambar dulu, lalu kirim audionya. Ketik !menu untuk panduan.'
              }, { quoted: msg });
              continue;
            }

            if (Date.now() - pending.time > 10 * 60 * 1000) {
              pendingImages.delete(jid);
              await sock.sendMessage(jid, { text: 'Gambar kedaluwarsa. Kirim ulang gambarnya.' });
              continue;
            }

            const audioBuffer = await downloadMediaMessage(
              msg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage }
            );

            await sock.sendMessage(jid, { sticker: pending.webp }, { quoted: msg });
            await sock.sendMessage(jid, {
              audio: audioBuffer,
              mimetype: audioMessage.mimetype || 'audio/mpeg',
              ptt: false
            });
            pendingImages.delete(jid);
            await sock.sendMessage(jid, { text: 'Selesai! Stiker dan audio sudah dikirim.' });
            continue;
          }

          if (command && !command.startsWith('!')) {
            await sock.sendMessage(jid, {
              text: 'Ketik !menu untuk melihat cara membuat stiker audio.'
            }, { quoted: msg });
          }
        } catch (err) {
          console.error('Message processing error:', err);
          try {
            await sock.sendMessage(msg.key.remoteJid, {
              text: 'Ada masalah saat memproses file. Coba kirim ulang dengan gambar dan audio yang umum (JPG/PNG dan MP3).'
            });
          } catch {}
        }
      }
    });
  } catch (err) {
    starting = false;
    console.error('Bot startup error:', err);
    setTimeout(startBot, 10000);
  }
}

if (!PHONE_NUMBER) {
  console.log('Set PHONE_NUMBER in the cloud service environment variables, including country code (example: 62812xxxxxxx).');
}

startBot();
