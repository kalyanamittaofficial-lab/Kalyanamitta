import { supabase } from './supabase';

const STORAGE_KEYS = {
  PROGRAMS: 'km_scheduled_programs_v1',
  ENROLLMENTS: 'km_program_enrollments_v1',
  WA_CONFIG: 'km_whatsapp_automation_config_v1',
  QUESTIONS: 'km_sakachcha_questions_v1',
};

// Extract 11-char YouTube Video ID from any YouTube URL or raw ID
export function extractYouTubeId(input) {
  if (!input) return '';
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const regex = /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?|live|shorts)\/|.*[?&]v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/;
  const match = trimmed.match(regex);
  return match ? match[1] : trimmed;
}

// Generate an anonymous spiritual nickname for Dharma Sakachcha callers
export function generateAnonymousName() {
  const prefixes = [
    'සදහම් මිතුරා',
    'කල්‍යාණ මිතුරා',
    'ධර්ම ගවේෂක',
    'උපාසක මිතුරා',
    'මෙත් සිත් ඇත්තා',
    'සතිමත් මිතුරා',
  ];
  const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const randomNum = Math.floor(100 + Math.random() * 900);
  return `${randomPrefix} #${randomNum}`;
}

// Normalize Sri Lankan or international phone number to 94XXXXXXXXX format
export function normalizeWhatsAppPhone(phone) {
  if (!phone) return '';
  const digits = phone.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `94${digits}`;
  }
  return digits;
}

const nowMs = Date.now();

export const INITIAL_PROGRAMS = [
  {
    id: 'km-sakachcha-live-01',
    type: 'sakachcha', // 'sakachcha' | 'youtube_deshana'
    call_mode: 'group', // 'group' | 'one_on_one'
    title: 'සතිපට්ඨාන භාවනා සහ ගැටලු නිරාකරණ නිර්නාමික දහම් සාකච්ඡාව',
    speaker_name: 'පූජ්‍ය කල්‍යාණමිත්ත ආරණ්‍යවාසී ස්වාමීන් වහන්සේ',
    description:
      'ඔබගේ පෞද්ගලික අනන්‍යතාවය හෝ දුරකථන අංකය හෙළි නොකර (100% Anonymous), නිර්නාමික නාමයකින් සම්බන්ධ වී භාවනා සහ දහම් ගැටලු සාකච්ඡා කළ හැකි සජීවී හඬ මණ්ඩපය.',
    scheduled_time: new Date(nowMs + 1000 * 60 * 45).toISOString(), // 45 mins from now
    duration_minutes: 90,
    room_code: 'Kalyanamitta_Sakachcha_Room_01',
    youtube_url: '',
    youtube_video_id: '',
    pdf_url: '',
    status: 'live', // 'upcoming' | 'live' | 'completed'
    auto_time_unlock: true,
    created_at: new Date(nowMs - 1000 * 60 * 60 * 3).toISOString(),
  },
  {
    id: 'km-deshana-sched-02',
    type: 'youtube_deshana',
    call_mode: 'group',
    title: 'ආර්ය අෂ්ටාංගික මාර්ගය සහ එදිනෙදා ජීවිතය — විශේෂ ධර්ම දේශනාව',
    speaker_name: 'පූජ්‍ය අගලකඩ සිරිසුමන නාහිමි',
    description:
      'නියමිත වේලාවට ස්වයංක්‍රීයව ආරම්භ වන විශේෂ ධර්ම දේශනාව. කලින් ලියාපදිංචි වීමෙන් දේශනාව ආරම්භ වන විටම ඔබගේ WhatsApp වෙත සබැඳිය ලබාගත හැක.',
    scheduled_time: new Date(nowMs + 1000 * 60 * 60 * 5).toISOString(), // 5 hours from now
    duration_minutes: 60,
    room_code: '',
    youtube_url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    youtube_video_id: 'jfKfPfyJRdk',
    pdf_url: '',
    status: 'upcoming',
    auto_time_unlock: true,
    created_at: new Date(nowMs - 1000 * 60 * 60 * 6).toISOString(),
  },
  {
    id: 'km-sakachcha-1on1-03',
    type: 'sakachcha',
    call_mode: 'one_on_one',
    title: 'පෞද්ගලික මානසික සුවය සහ දහම් උපදේශනය (1-on-1 නිර්නාමික ඇමතුම)',
    speaker_name: 'කල්‍යාණමිත්ත ධර්ම උපදේශක මණ්ඩලය',
    description:
      'ජීවිතයේ පෞද්ගලික ගැටලු සහ මානසික පීඩාවන් සඳහා දුරකථන අංකය සඟවා (Anonymous Voice Call) 1-ට-1 පෞද්ගලිකව සාකච්ඡා කිරීමට කලින් වේලාවක් වෙන්කර ගන්න.',
    scheduled_time: new Date(nowMs + 1000 * 60 * 60 * 24).toISOString(), // Tomorrow
    duration_minutes: 45,
    room_code: 'Kalyanamitta_Private_Counsel_03',
    youtube_url: '',
    youtube_video_id: '',
    pdf_url: '',
    status: 'upcoming',
    auto_time_unlock: true,
    created_at: new Date(nowMs - 1000 * 60 * 60 * 12).toISOString(),
  },
];

export const INITIAL_ENROLLMENTS = [
  {
    id: 'enr-sample-1',
    program_id: 'km-sakachcha-live-01',
    nickname: 'සදහම් මිතුරා #204',
    whatsapp_number: '0774567890',
    question: 'භාවනා කරන විට සිතට එන අතීත සිතිවිලි පාලනය කරගන්නේ කෙසේද?',
    reminder_sent: false,
    created_at: new Date(nowMs - 1000 * 60 * 50).toISOString(),
  },
  {
    id: 'enr-sample-2',
    program_id: 'km-deshana-sched-02',
    nickname: 'උපාසක මිතුරා #512',
    whatsapp_number: '0712345678',
    question: 'සම්මා ආජීවය නූතන රැකියා සමඟ ගළපාගන්නා ආකාරය පැහැදිලි කර දෙන්න.',
    reminder_sent: false,
    created_at: new Date(nowMs - 1000 * 60 * 30).toISOString(),
  },
];

// Check if a program is currently active/unlocked based on status or scheduled time
export function isProgramUnlocked(program) {
  if (!program) return false;
  if (program.status === 'live') return true;
  if (program.status === 'completed') return false;
  if (program.auto_time_unlock && program.scheduled_time) {
    const startMs = new Date(program.scheduled_time).getTime();
    return Date.now() >= startMs;
  }
  return false;
}

// Fetch all scheduled programs (Supabase + localStorage fallback)
export async function fetchScheduledPrograms() {
  let programs = [];

  try {
    const { data, error } = await supabase
      .from('scheduled_programs')
      .select('*')
      .order('scheduled_time', { ascending: true });

    if (!error && data && data.length > 0) {
      programs = data;
    }
  } catch (err) {
    console.warn('Supabase scheduled_programs notice:', err);
  }

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRAMS) || '[]');
    if (local.length > 0) {
      const existingIds = new Set(programs.map((p) => p.id));
      local.forEach((p) => {
        if (!existingIds.has(p.id)) programs.push(p);
      });
    }
  } catch (e) {
    console.error(e);
  }

  if (programs.length === 0) {
    programs = INITIAL_PROGRAMS;
    try {
      localStorage.setItem(STORAGE_KEYS.PROGRAMS, JSON.stringify(INITIAL_PROGRAMS));
    } catch {}
  }

  // Sort so live first, then upcoming by scheduled_time
  return programs.sort((a, b) => {
    const aLive = isProgramUnlocked(a) ? 0 : 1;
    const bLive = isProgramUnlocked(b) ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime();
  });
}

// Create or update a scheduled program
export async function saveScheduledProgram(programData) {
  const id = programData.id || `km-prog-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const videoId = extractYouTubeId(programData.youtube_url || programData.youtube_video_id || '');
  const roomCode =
    programData.room_code ||
    `Kalyanamitta_Sakachcha_${id.replace(/[^a-zA-Z0-9]/g, '_')}`;

  const record = {
    ...programData,
    id,
    youtube_video_id: videoId,
    room_code: roomCode,
    updated_at: new Date().toISOString(),
    created_at: programData.created_at || new Date().toISOString(),
  };

  try {
    await supabase.from('scheduled_programs').upsert([record]);
  } catch (err) {
    console.warn('Supabase upsert scheduled_programs notice:', err);
  }

  try {
    const existing = await fetchScheduledPrograms();
    const idx = existing.findIndex((p) => p.id === id);
    let updated;
    if (idx >= 0) {
      updated = [...existing];
      updated[idx] = record;
    } else {
      updated = [record, ...existing];
    }
    localStorage.setItem(STORAGE_KEYS.PROGRAMS, JSON.stringify(updated));
  } catch (e) {
    console.error(e);
  }

  return record;
}

// Delete a scheduled program
export async function deleteScheduledProgram(id) {
  try {
    await supabase.from('scheduled_programs').delete().eq('id', id);
  } catch {}

  try {
    const existing = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRAMS) || '[]');
    const updated = existing.filter((p) => p.id !== id);
    localStorage.setItem(STORAGE_KEYS.PROGRAMS, JSON.stringify(updated));
  } catch {}
}

// Fetch enrollments
export async function fetchProgramEnrollments(programId = null) {
  let enrollments = [];

  try {
    let query = supabase
      .from('program_enrollments')
      .select('*')
      .order('created_at', { ascending: false });
    if (programId) query = query.eq('program_id', programId);

    const { data, error } = await query;
    if (!error && data && data.length > 0) {
      enrollments = data;
    }
  } catch (err) {
    console.warn('Supabase program_enrollments notice:', err);
  }

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENROLLMENTS) || '[]');
    if (local.length > 0) {
      const existingIds = new Set(enrollments.map((e) => e.id));
      local.forEach((e) => {
        if (!existingIds.has(e.id)) enrollments.push(e);
      });
    }
  } catch {}

  if (enrollments.length === 0) {
    enrollments = INITIAL_ENROLLMENTS;
    try {
      localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(INITIAL_ENROLLMENTS));
    } catch {}
  }

  if (programId) {
    return enrollments.filter((e) => e.program_id === programId);
  }
  return enrollments;
}

// Enroll a user for a future session + trigger automatic WhatsApp webhook if configured
export async function enrollInProgram({ program, nickname, whatsapp_number, question }) {
  const id = `enr-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const safeNickname = (nickname || '').trim() || generateAnonymousName();
  const record = {
    id,
    program_id: program.id,
    nickname: safeNickname,
    whatsapp_number: whatsapp_number.trim(),
    question: (question || '').trim(),
    reminder_sent: false,
    created_at: new Date().toISOString(),
  };

  try {
    await supabase.from('program_enrollments').insert([record]);
  } catch (err) {
    console.warn('Supabase enroll notice:', err);
  }

  try {
    const all = await fetchProgramEnrollments();
    const updated = [record, ...all];
    localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(updated));
  } catch (e) {
    console.error(e);
  }

  // Also save question if provided
  if (record.question) {
    await submitAnonymousQuestion({
      program_id: program.id,
      nickname: safeNickname,
      question: record.question,
    });
  }

  // Attempt automatic WhatsApp API dispatch if Admin configured a gateway
  const autoResult = await triggerAutomatedWhatsAppMessage(record, program, 'enrollment_confirm');

  return { enrollment: record, autoSent: autoResult.sent };
}

export async function markEnrollmentReminderSent(enrollmentId) {
  try {
    await supabase
      .from('program_enrollments')
      .update({ reminder_sent: true })
      .eq('id', enrollmentId);
  } catch {}

  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENROLLMENTS) || '[]');
    const updated = all.map((e) => (e.id === enrollmentId ? { ...e, reminder_sent: true } : e));
    localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(updated));
  } catch {}
}

// Anonymous Questions inside a Sakachcha session
export async function fetchAnonymousQuestions(programId) {
  let list = [];
  try {
    const { data, error } = await supabase
      .from('sakachcha_questions')
      .select('*')
      .eq('program_id', programId)
      .order('created_at', { ascending: false });
    if (!error && data) list = data;
  } catch {}

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS) || '[]');
    const existingIds = new Set(list.map((q) => q.id));
    local
      .filter((q) => q.program_id === programId)
      .forEach((q) => {
        if (!existingIds.has(q.id)) list.push(q);
      });
  } catch {}

  return list;
}

export async function submitAnonymousQuestion({ program_id, nickname, question }) {
  const item = {
    id: `q-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 5)}`,
    program_id,
    nickname: nickname || generateAnonymousName(),
    question: question.trim(),
    created_at: new Date().toISOString(),
  };

  try {
    await supabase.from('sakachcha_questions').insert([item]);
  } catch {}

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.QUESTIONS) || '[]');
    localStorage.setItem(STORAGE_KEYS.QUESTIONS, JSON.stringify([item, ...local]));
  } catch {}

  return item;
}

// WhatsApp Automation Config (supports Free Webhook / Green-API / UltraMsg / Meta Cloud API + Browser Direct)
export function getWhatsAppAutomationConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.WA_CONFIG) || '{}');
    return {
      provider: saved.provider || 'browser_direct', // 'browser_direct' | 'green_api' | 'ultramsg' | 'webhook'
      webhook_url: saved.webhook_url || '',
      api_instance_id: saved.api_instance_id || '',
      api_token: saved.api_token || '',
      admin_whatsapp: saved.admin_whatsapp || '94770000000',
      auto_send_on_enroll: saved.auto_send_on_enroll ?? true,
      auto_send_on_start: saved.auto_send_on_start ?? true,
    };
  } catch {
    return {
      provider: 'browser_direct',
      webhook_url: '',
      api_instance_id: '',
      api_token: '',
      admin_whatsapp: '94770000000',
      auto_send_on_enroll: true,
      auto_send_on_start: true,
    };
  }
}

export function saveWhatsAppAutomationConfig(config) {
  localStorage.setItem(STORAGE_KEYS.WA_CONFIG, JSON.stringify(config));
}

// Build formatted WhatsApp messages for sessions
export function buildSessionWhatsAppMessage(program, enrollment = null, messageType = 'reminder') {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kalyanamitta.lk';
  const sessionUrl = `${origin}/sakachcha/${program.id}`;
  const dateStr = program.scheduled_time
    ? new Date(program.scheduled_time).toLocaleDateString('si-LK', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : '';
  const timeStr = program.scheduled_time
    ? new Date(program.scheduled_time).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const isSakachcha = program.type === 'sakachcha';
  const badge = isSakachcha
    ? '🎙️ *නිර්නාමික දහම් සාකච්ඡා හඬ මණ්ඩපය (Anonymous Dharma Sakachcha)*'
    : '📺 *විශේෂ ධර්ම දේශනා විකාශය (Scheduled Dhamma Deshana)*';

  if (messageType === 'enrollment_confirm') {
    return (
      `තෙරුවන් සරණයි! 🙏 (${enrollment?.nickname || 'කල්‍යාණ මිතුර'})\n\n` +
      `ඔබ කල්‍යාණමිත්ත වැඩසටහන සඳහා සාර්ථකව ලියාපදිංචි විය:\n\n` +
      `${badge}\n` +
      `📌 *වැඩසටහන:* ${program.title}\n` +
      `🧘 *මෙහෙයවීම:* ${program.speaker_name || 'කල්‍යාණමිත්ත මණ්ඩලය'}\n` +
      `📅 *දිනය සහ වේලාව:* ${dateStr} | ${timeStr}\n\n` +
      (isSakachcha
        ? `🔒 *100% පෞද්ගලිකත්වය සුරැකේ:* ඔබගේ දුරකථන අංකය කිසිවෙකුටත් නොපෙනෙන අතර වෙබ් අඩවිය හරහා නිර්නාමිකව සාකච්ඡාවට සම්බන්ධ විය හැක.\n\n`
        : `⏰ නියමිත වේලාවට පහත සබැඳියෙන් දේශනාව ස්වයංක්‍රීයව විකාශය වේ.\n\n`) +
      `👉 *සම්බන්ධ වීමේ සබැඳිය (Direct Link):*\n${sessionUrl}\n\n` +
      `- කල්‍යාණමිත්ත ශාසනික මෙහෙවර`
    );
  }

  if (messageType === 'group_share') {
    return (
      `තෙරුවන් සරණයි! 🙏\n\n` +
      `${badge}\n\n` +
      `*${program.title}*\n` +
      `🧘 ${program.speaker_name || 'කල්‍යාණමිත්ත මණ්ඩලය'}\n` +
      `📅 ${dateStr} | ⏰ ${timeStr}\n\n` +
      (isSakachcha
        ? `🔒 ඔබගේ WhatsApp අංකය හෙළි නොකර (100% Anonymous Voice Call) වෙබ් අඩවිය හරහා නිර්නාමිකව සජීවී හඬ සාකච්ඡාවට එක්වන්න හෝ කලින් ලියාපදිංචි වන්න:\n\n`
        : `📺 නියමිත වේලාවට විකාශය වන ධර්ම දේශනාවට දැන්ම ලියාපදිංචි වී WhatsApp සිහිකැඳවීම ලබාගන්න:\n\n`) +
      `👉 ${sessionUrl}\n\n` +
      `- කල්‍යාණමිත්ත ශාසනික මෙහෙවර`
    );
  }

  // Default: 'reminder' / 'live_now'
  return (
    `තෙරුවන් සරණයි ${enrollment?.nickname || 'කල්‍යාණ මිතුර'}! 🙏\n\n` +
    `🔴 *ඔබ ලියාපදිංචි වූ වැඩසටහන දැන් ආරම්භ වීමට සූදානම්!*\n\n` +
    `${badge}\n` +
    `📌 *${program.title}*\n` +
    `🧘 ${program.speaker_name || ''}\n\n` +
    (isSakachcha
      ? `🔒 පහත සබැඳිය ක්ලික් කර ඔබගේ දුරකථන අංකය හෙළි නොකර නිර්නාමිකව (Anonymous Audio Call) සාකච්ඡාවට එක්වන්න:\n`
      : `📺 පහත සබැඳිය ක්ලික් කර ධර්ම දේශනාවට දැන්ම සම්බන්ධ වන්න:\n`) +
    `👉 ${sessionUrl}\n\n` +
    `- කල්‍යාණමිත්ත ශාසනික මෙහෙවර`
  );
}

// Send automated WhatsApp message via configured provider (or return direct WhatsApp URL)
export async function triggerAutomatedWhatsAppMessage(enrollment, program, messageType = 'reminder') {
  const config = getWhatsAppAutomationConfig();
  const phone = normalizeWhatsAppPhone(enrollment?.whatsapp_number);
  const message = buildSessionWhatsAppMessage(program, enrollment, messageType);

  if (!phone) {
    return { sent: false, reason: 'no_phone', message };
  }

  try {
    // 1. Green-API (Free developer instance available at green-api.com)
    if (config.provider === 'green_api' && config.api_instance_id && config.api_token) {
      const url = `https://api.green-api.com/waInstance${config.api_instance_id}/sendMessage/${config.api_token}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chatId: `${phone}@c.us`,
          message,
        }),
      });
      if (res.ok) {
        await markEnrollmentReminderSent(enrollment.id);
        return { sent: true, provider: 'green_api', message };
      }
    }

    // 2. UltraMsg API
    if (config.provider === 'ultramsg' && config.api_instance_id && config.api_token) {
      const url = `https://api.ultramsg.com/${config.api_instance_id}/messages/chat`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: config.api_token,
          to: `+${phone}`,
          body: message,
        }),
      });
      if (res.ok) {
        await markEnrollmentReminderSent(enrollment.id);
        return { sent: true, provider: 'ultramsg', message };
      }
    }

    // 3. Custom Webhook (Make.com / n8n / Zapier / Custom Node Bot)
    if (config.provider === 'webhook' && config.webhook_url) {
      const res = await fetch(config.webhook_url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone,
          nickname: enrollment.nickname,
          program_id: program.id,
          program_title: program.title,
          scheduled_time: program.scheduled_time,
          message_type: messageType,
          message,
        }),
      });
      if (res.ok) {
        await markEnrollmentReminderSent(enrollment.id);
        return { sent: true, provider: 'webhook', message };
      }
    }
  } catch (err) {
    console.warn('Automated WhatsApp gateway notice:', err);
  }

  return {
    sent: false,
    waUrl: `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`,
    message,
  };
}
