import axios from 'axios';
import { eq } from 'drizzle-orm';
import { db } from '../db/client.js';
import { users } from '../db/schema.js';

export type ExpoPushMessage = {
    to: string;
    title: string;
    body: string;
    data?: Record<string, any>;
};

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_LIMIT = 100;

// Expo answers with one ticket per message, in order. A DeviceNotRegistered ticket means the token is dead.
export const sendExpoPushMany = async (messages: ExpoPushMessage[]) => {
    let ok = true;
    for (let i = 0; i < messages.length; i += EXPO_BATCH_LIMIT) {
        const chunk = messages.slice(i, i + EXPO_BATCH_LIMIT);
        try {
            const response = await axios.post(
                EXPO_PUSH_URL,
                chunk.map((m) => ({ to: m.to, sound: 'default', title: m.title, body: m.body, data: m.data || {} }))
            );
            const tickets = Array.isArray(response.data?.data) ? response.data.data : [];
            for (let j = 0; j < tickets.length; j++) {
                if (tickets[j]?.status === 'ok') continue;
                ok = false;
                if (tickets[j]?.details?.error === 'DeviceNotRegistered' && chunk[j]) {
                    await db.update(users).set({ expoPushToken: null }).where(eq(users.expoPushToken, chunk[j].to))
                        .catch((e) => console.error('Expo token cleanup error:', e.message));
                }
            }
        } catch (error: any) {
            ok = false;
            console.error('Expo Push Error:', error.response?.data || error.message);
        }
    }
    return ok;
};

export const sendExpoPush = async (
    expoPushToken: string,
    title: string,
    body: string,
    data?: Record<string, any>
) => sendExpoPushMany([{ to: expoPushToken, title, body, data }]);
