import { supabase } from './supabase';

const STORAGE_KEYS = {
  PROGRAMS: 'km_scheduled_programs_v1',
  ENROLLMENTS: 'km_program_enrollments_v1',
  WA_CONFIG: 'km_whatsapp_automation_config_v1',
  QUESTIONS: 'km_deshana_questions_v1',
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

// Generate a default display name if user leaves name blank during enrollment
export function generateAnonymousName() {
  const prefixes = [
    'සදහම් මිතුරා',
    'කල්‍යාණ මිතුරා',
    'ධර්ම ගවේෂක',
    'උපාසක මිතුරා',
  ];
  const randomPrefix = prefixes[Math.floor(Math.random() * prefixes.length)];
  const randomNum = Math.floor(100 + Math.random() * 900);
  return `${randomPrefix} #${randomNum}`;
}

// Normalize Sri Lankan or international phone number to 94XXXXXXXXX format
export function normalizeWhatsAppPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `94${digits}`;
  }
  return digits;
}

// Encode program metadata into a URL-safe base64 string so shared WhatsApp links work on any device
export function encodeProgramToQuery(program) {
  if (!program) return '';
  try {
    const minimal = {
      i: program.id,
      y: 'youtube_deshana',
      t: program.title,
      s: program.speaker_name,
      d: program.description,
      tm: program.scheduled_time,
      du: program.duration_minutes,
      v: program.youtube_video_id,
      st: program.status,
    };
    return encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(minimal)))));
  } catch {
    return '';
  }
}

export function decodeProgramFromQuery(encodedStr) {
  if (!encodedStr) return null;
  try {
    const json = decodeURIComponent(escape(atob(decodeURIComponent(encodedStr))));
    const m = JSON.parse(json);
    if (!m || !m.i || !m.t) return null;
    if (m.y === 'sakachcha') return null;
    return {
      id: m.i,
      type: 'youtube_deshana',
      title: m.t,
      speaker_name: m.s || '',
      description: m.d || '',
      scheduled_time: m.tm || new Date().toISOString(),
      duration_minutes: m.du || 60,
      youtube_video_id: m.v || '',
      youtube_url: m.v ? `https://www.youtube.com/watch?v=${m.v}` : '',
      status: m.st || 'upcoming',
      auto_time_unlock: true,
    };
  } catch {
    return null;
  }
}

export function getShareableSessionUrl(program) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://kalyanamitta.lk';
  const encoded = encodeProgramToQuery(program);
  return encoded
    ? `${origin}/deshana/${program.id}?p=${encoded}`
    : `${origin}/deshana/${program.id}`;
}

const nowMs = Date.now();

export const INITIAL_PROGRAMS = [
  {
    id: 'km-deshana-sched-02',
    type: 'youtube_deshana',
    title: 'ආර්ය අෂ්ටාංගික මාර්ගය සහ එදිනෙදා ජීවිතය — විශේෂ ධර්ම දේශනාව',
    speaker_name: 'පූජ්‍ය අගලකඩ සිරිසුමන නාහිමි',
    description:
      'නියමිත වේලාවට ස්වයංක්‍රීයව ආරම්භ වන විශේෂ ධර්ම දේශනාව. කලින් ලියාපදිංචි වීමෙන් දේශනාව ආරම්භ වන විටම ඔබගේ WhatsApp වෙත ස්වයංක්‍රීයව සබැඳිය ලබාගත හැක.',
    scheduled_time: new Date(nowMs + 1000 * 60 * 60 * 5).toISOString(),
    duration_minutes: 60,
    youtube_url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    youtube_video_id: 'jfKfPfyJRdk',
    pdf_url: '',
    status: 'upcoming',
    auto_time_unlock: true,
    created_at: new Date(nowMs - 1000 * 60 * 60 * 6).toISOString(),
  },
];

// Check if a scheduled program is currently active/unlocked based on status or scheduled time
export function isProgramUnlocked(program) {
  if (!program) return false;
  if (program.status === 'live') return true;
  if (program.status === 'completed') return false;
  if (program.auto_time_unlock !== false && program.scheduled_time) {
    const startMs = new Date(program.scheduled_time).getTime();
    const endMs = startMs + (program.duration_minutes || 120) * 60 * 1000;
    return Date.now() >= startMs && Date.now() <= endMs;
  }
  return false;
}

// Check if live_broadcast row should be treated as live right now (either manual is_live OR scheduled time reached)
export function isLiveBroadcastTimeActive(broadcastRow) {
  if (!broadcastRow) return false;
  if (broadcastRow.is_live) return true;
  if (broadcastRow.video_id && broadcastRow.next_scheduled_time) {
    const schedMs = new Date(broadcastRow.next_scheduled_time).getTime();
    const threeHoursMs = 3 * 60 * 60 * 1000;
    const now = Date.now();
    return now >= schedMs && now <= schedMs + threeHoursMs;
  }
  return false;
}

// Fetch all scheduled YouTube Deshana programs
export async function fetchScheduledPrograms() {
  let programs = [];
  const seenIds = new Set();

  const addProgram = (p) => {
    if (!p || !p.id || p.type === 'sakachcha' || seenIds.has(p.id)) return;
    seenIds.add(p.id);
    programs.push({ ...p, type: 'youtube_deshana' });
  };

  try {
    const { data, error } = await supabase
      .from('scheduled_programs')
      .select('*')
      .order('scheduled_time', { ascending: true });

    if (!error && data && data.length > 0) {
      data.forEach(addProgram);
    }
  } catch {}

  try {
    const { data: noticeRows } = await supabase
      .from('notices')
      .select('*')
      .order('date', { ascending: false })
      .limit(30);

    if (noticeRows && Array.isArray(noticeRows)) {
      noticeRows.forEach((row) => {
        if (row.thumbnail && row.thumbnail.startsWith('km_prog_json:')) {
          const decoded = decodeProgramFromQuery(row.thumbnail.replace('km_prog_json:', ''));
          if (decoded) {
            addProgram({ ...decoded, notice_db_id: row.id });
          }
        }
      });
    }
  } catch {}

  try {
    const { data: lb } = await supabase
      .from('live_broadcast')
      .select('*')
      .eq('id', 1)
      .single();

    if (lb && (lb.video_id || lb.next_scheduled_time)) {
      const lbProg = {
        id: 'km-main-live-broadcast',
        type: 'youtube_deshana',
        title: lb.next_title || lb.sermon_title || 'විශේෂ සජීවී ධර්ම දේශනාව',
        speaker_name: lb.speaker_name || 'ගෞරවනීය ස්වාමීන් වහන්සේ',
        description:
          lb.description ||
          'නියමිත වේලාවට ස්වයංක්‍රීයව විකාශය වන විශේෂ ධර්ම දේශනාව. WhatsApp සිහිකැඳවීම සඳහා දැන්ම ලියාපදිංචි වන්න.',
        scheduled_time: lb.next_scheduled_time || new Date().toISOString(),
        duration_minutes: 90,
        youtube_url: lb.video_id ? `https://www.youtube.com/watch?v=${lb.video_id}` : '',
        youtube_video_id: lb.video_id || '',
        pdf_url: lb.pdf_url || '',
        status: lb.is_live ? 'live' : 'upcoming',
        auto_time_unlock: true,
        created_at: lb.updated_at || new Date().toISOString(),
      };
      addProgram(lbProg);
    }
  } catch {}

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRAMS) || '[]');
    if (local.length > 0) {
      local.forEach(addProgram);
    }
  } catch {}

  if (programs.length === 0) {
    INITIAL_PROGRAMS.forEach(addProgram);
    try {
      localStorage.setItem(STORAGE_KEYS.PROGRAMS, JSON.stringify(INITIAL_PROGRAMS));
    } catch {}
  }

  return programs.sort((a, b) => {
    const aLive = isProgramUnlocked(a) ? 0 : 1;
    const bLive = isProgramUnlocked(b) ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime();
  });
}

// Create or update a scheduled YouTube Deshana program AND automatically publish to NoticeBoard + LiveBroadcast
export async function saveScheduledProgram(programData) {
  const id =
    programData.id || `km-prog-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 6)}`;
  const videoId = extractYouTubeId(programData.youtube_url || programData.youtube_video_id || '');

  const record = {
    ...programData,
    id,
    type: 'youtube_deshana',
    youtube_video_id: videoId,
    updated_at: new Date().toISOString(),
    created_at: programData.created_at || new Date().toISOString(),
  };

  try {
    await supabase.from('scheduled_programs').upsert([record]);
  } catch {}

  try {
    const schedDateObj = record.scheduled_time ? new Date(record.scheduled_time) : new Date();
    const dateStr = schedDateObj.toISOString().split('T')[0];
    const timeStr = schedDateObj.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const encodedMeta = `km_prog_json:${encodeProgramToQuery(record)}`;
    const sharePath = `/deshana/${record.id}?p=${encodeProgramToQuery(record)}`;

    const noticePayload = {
      type: record.status === 'live' ? 'live' : 'upcoming',
      title: record.title,
      speaker: record.speaker_name || 'ගෞරවනීය ස්වාමීන් වහන්සේ',
      platform: 'Kalyanamitta Scheduled YouTube',
      description: record.description || '',
      date: dateStr,
      time: timeStr,
      duration: `${record.duration_minutes || 60} mins`,
      thumbnail: encodedMeta,
      has_notes: Boolean(record.pdf_url),
      link_url: sharePath,
      link_text: 'දේශනාවට ලියාපදිංචි වන්න',
    };

    await supabase.from('notices').insert([noticePayload]);
  } catch (err) {
    console.warn('Notice mirror notice:', err);
  }

  if (videoId) {
    try {
      await supabase
        .from('live_broadcast')
        .update({
          is_live: record.status === 'live',
          video_id: videoId,
          next_scheduled_time: record.scheduled_time,
          next_title: record.title,
          sermon_title: record.title,
          speaker_name: record.speaker_name || '',
          description: record.description || '',
          pdf_url: record.pdf_url || '',
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1);
    } catch (err) {
      console.warn('Live broadcast sync notice:', err);
    }
  }

  try {
    const existing = JSON.parse(localStorage.getItem(STORAGE_KEYS.PROGRAMS) || '[]');
    const filtered = existing.filter((p) => p.type !== 'sakachcha');
    const idx = filtered.findIndex((p) => p.id === id);
    let updated;
    if (idx >= 0) {
      updated = [...filtered];
      updated[idx] = record;
    } else {
      updated = [record, ...filtered];
    }
    localStorage.setItem(STORAGE_KEYS.PROGRAMS, JSON.stringify(updated));
  } catch {}

  return record;
}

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

export async function fetchProgramEnrollments(programId = null) {
  let enrollments = [];
  const seenKeys = new Set();

  const addEnr = (e) => {
    if (!e) return;
    const key = e.id || `${e.program_id}_${e.whatsapp_number}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    enrollments.push(e);
  };

  try {
    let query = supabase
      .from('program_enrollments')
      .select('*')
      .order('created_at', { ascending: false });
    if (programId) query = query.eq('program_id', programId);

    const { data, error } = await query;
    if (!error && data) {
      data.forEach(addEnr);
    }
  } catch {}

  try {
    const { data: leads } = await supabase
      .from('community_leads')
      .select('*')
      .order('created_at', { ascending: false });

    if (leads && Array.isArray(leads)) {
      leads.forEach((l) => {
        if (l.referral_source && l.referral_source.startsWith('enroll:')) {
          const progId = l.referral_source.replace('enroll:', '');
          addEnr({
            id: l.id,
            lead_db_id: l.id,
            program_id: progId,
            nickname: l.full_name || 'සදහම් මිතුරා',
            whatsapp_number: l.whatsapp_number,
            question: l.district || '',
            reminder_sent: l.status === 'reminder_sent',
            created_at: l.created_at,
          });
        }
      });
    }
  } catch {}

  try {
    const local = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENROLLMENTS) || '[]');
    local.forEach(addEnr);
  } catch {}

  if (programId) {
    return enrollments.filter((e) => e.program_id === programId);
  }
  return enrollments;
}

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
  } catch {}

  try {
    await supabase.from('community_leads').insert([
      {
        full_name: safeNickname,
        whatsapp_number: record.whatsapp_number,
        district: record.question || 'ධර්ම දේශනා ලියාපදිංචිය',
        age_group: 'YouTube Deshana',
        interest: program.title,
        referral_source: `enroll:${program.id}`,
        status: 'pending_reminder',
        created_at: record.created_at,
      },
    ]);
  } catch (err) {
    console.warn('Supabase community_leads mirror notice:', err);
  }

  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENROLLMENTS) || '[]');
    localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify([record, ...all]));
  } catch {}

  const autoResult = await triggerAutomatedWhatsAppMessage(
    record,
    program,
    'enrollment_confirm'
  );

  return { enrollment: record, autoSent: autoResult.sent, waUrl: autoResult.waUrl };
}

export async function markEnrollmentReminderSent(enrollmentId, whatsappNumber = null, programId = null) {
  try {
    await supabase
      .from('program_enrollments')
      .update({ reminder_sent: true })
      .eq('id', enrollmentId);
  } catch {}

  try {
    if (whatsappNumber && programId) {
      await supabase
        .from('community_leads')
        .update({ status: 'reminder_sent' })
        .eq('whatsapp_number', whatsappNumber)
        .eq('referral_source', `enroll:${programId}`);
    } else {
      await supabase
        .from('community_leads')
        .update({ status: 'reminder_sent' })
        .eq('id', enrollmentId);
    }
  } catch {}

  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENROLLMENTS) || '[]');
    const updated = all.map((e) =>
      e.id === enrollmentId ||
      (whatsappNumber && e.whatsapp_number === whatsappNumber && e.program_id === programId)
        ? { ...e, reminder_sent: true }
        : e
    );
    localStorage.setItem(STORAGE_KEYS.ENROLLMENTS, JSON.stringify(updated));
  } catch {}
}

export function getWhatsAppAutomationConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.WA_CONFIG) || '{}');
    return {
      provider: saved.provider || 'browser_direct',
      local_bot_url: saved.local_bot_url || 'http://localhost:3001',
      webhook_url: saved.webhook_url || '',
      api_instance_id: saved.api_instance_id || '',
      api_token: saved.api_token || '',
      auto_send_on_enroll: saved.auto_send_on_enroll ?? true,
      auto_send_on_start: saved.auto_send_on_start ?? true,
    };
  } catch {
    return {
      provider: 'browser_direct',
      local_bot_url: 'http://localhost:3001',
      webhook_url: '',
      api_instance_id: '',
      api_token: '',
      auto_send_on_enroll: true,
      auto_send_on_start: true,
    };
  }
}

export function saveWhatsAppAutomationConfig(config) {
  localStorage.setItem(STORAGE_KEYS.WA_CONFIG, JSON.stringify(config));
}

export function buildSessionWhatsAppMessage(program, enrollment = null, messageType = 'reminder') {
  const sessionUrl = getShareableSessionUrl(program);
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

  const badge = '📺 *විශේෂ ධර්ම දේශනා විකාශය (Scheduled Dhamma Deshana)*';

  if (messageType === 'enrollment_confirm') {
    return (
      `තෙරුවන් සරණයි! 🙏 (${enrollment?.nickname || 'කල්‍යාණ මිතුර'})\n\n` +
      `ඔබ කල්‍යාණමිත්ත ධර්ම දේශනාව සඳහා සාර්ථකව ලියාපදිංචි විය:\n\n` +
      `${badge}\n` +
      `📌 *දේශනාව:* ${program.title}\n` +
      `🧘 *මෙහෙයවීම:* ${program.speaker_name || 'කල්‍යාණමිත්ත මණ්ඩලය'}\n` +
      `📅 *දිනය සහ වේලාව:* ${dateStr} | ${timeStr}\n\n` +
      `⏰ නියමිත දිනයේදී සහ වේලාවට ඔබට ස්වයංක්‍රීයව සිහිකැඳවීමේ පණිවිඩයක් ලැබෙනු ඇත.\n\n` +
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
      `📺 නියමිත වේලාවට විකාශය වන ධර්ම දේශනාවට දැන්ම ලියාපදිංචි වී ස්වයංක්‍රීය WhatsApp සිහිකැඳවීම ලබාගන්න:\n\n` +
      `👉 ${sessionUrl}\n\n` +
      `- කල්‍යාණමිත්ත ශාසනික මෙහෙවර`
    );
  }

  return (
    `තෙරුවන් සරණයි ${enrollment?.nickname || 'කල්‍යාණ මිතුර'}! 🙏\n\n` +
    `🔴 *ඔබ ලියාපදිංචි වූ ධර්ම දේශනාව දැන් ආරම්භ වී ඇත!*\n\n` +
    `${badge}\n` +
    `📌 *${program.title}*\n` +
    `🧘 ${program.speaker_name || ''}\n\n` +
    `📺 පහත සබැඳිය ක්ලික් කර ධර්ම දේශනාවට දැන්ම සම්බන්ධ වන්න:\n` +
    `👉 ${sessionUrl}\n\n` +
    `- කල්‍යාණමිත්ත ශාසනික මෙහෙවර`
  );
}

export async function triggerAutomatedWhatsAppMessage(enrollment, program, messageType = 'reminder') {
  const config = getWhatsAppAutomationConfig();
  const phone = normalizeWhatsAppPhone(enrollment?.whatsapp_number);
  const message = buildSessionWhatsAppMessage(program, enrollment, messageType);

  if (!phone) {
    return { sent: false, reason: 'no_phone', message };
  }

  try {
    if (config.api_instance_id && config.api_token && config.provider === 'green_api') {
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
        if (messageType === 'reminder') {
          await markEnrollmentReminderSent(enrollment.id, enrollment.whatsapp_number, program.id);
        }
        return { sent: true, provider: 'green_api', message };
      }
    }

    if (config.api_instance_id && config.api_token && config.provider === 'ultramsg') {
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
        if (messageType === 'reminder') {
          await markEnrollmentReminderSent(enrollment.id, enrollment.whatsapp_number, program.id);
        }
        return { sent: true, provider: 'ultramsg', message };
      }
    }

    if (config.webhook_url && config.provider === 'webhook') {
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
        if (messageType === 'reminder') {
          await markEnrollmentReminderSent(enrollment.id, enrollment.whatsapp_number, program.id);
        }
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

let isSchedulerTickRunning = false;
export async function runAutoSchedulerTick() {
  if (isSchedulerTickRunning) return;
  isSchedulerTickRunning = true;

  try {
    const [programs, enrollments] = await Promise.all([
      fetchScheduledPrograms(),
      fetchProgramEnrollments(),
    ]);

    const now = Date.now();

    for (const prog of programs) {
      if (!prog.scheduled_time) continue;
      const startMs = new Date(prog.scheduled_time).getTime();
      const diffMinutes = (startMs - now) / 60000;

      if (diffMinutes <= 10 && diffMinutes >= -60) {
        if (diffMinutes <= 0 && prog.youtube_video_id) {
          try {
            await supabase
              .from('live_broadcast')
              .update({
                is_live: true,
                video_id: prog.youtube_video_id,
                sermon_title: prog.title,
                speaker_name: prog.speaker_name || '',
                updated_at: new Date().toISOString(),
              })
              .eq('id', 1)
              .eq('is_live', false);
          } catch {}
        }

        const pendingEnrollments = enrollments.filter(
          (e) => e.program_id === prog.id && !e.reminder_sent
        );

        for (const enr of pendingEnrollments) {
          await triggerAutomatedWhatsAppMessage(enr, prog, 'reminder');
        }
      }
    }
  } catch (err) {
    console.warn('Auto-scheduler tick notice:', err);
  } finally {
    isSchedulerTickRunning = false;
  }
}
