const db = require('../config/database');
const VolunteerModel = require('../models/volunteerModel');
const SettingsModel = require('../models/settingsModel');

function tokenize(str) {
  if (!str) return [];
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['department', 'centre', 'school', 'studies', 'science', 'with', 'from', 'that', 'this'].includes(w));
}

function formatYMD(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return `${val.getFullYear()}-${String(val.getMonth() + 1).padStart(2, '0')}-${String(val.getDate()).padStart(2, '0')}`;
  }
  return String(val).slice(0, 10);
}

exports.getRecommendations = async (req, res) => {
  try {
    const volunteer = await VolunteerModel.findByUserId(req.user.id);
    if (!volunteer) {
      return res.status(404).json({ success: false, error: 'Volunteer profile not found.' });
    }

    const requiredHours = parseFloat(await SettingsModel.getSetting('required_hours', '120')) || 120;
    const totalHours = parseFloat(volunteer.total_hours || 0);

    // Fetch open upcoming events in volunteer's unit or all-units that volunteer has not signed up for yet
    const [events] = await db.query(
      `SELECT e.id, e.title, e.description, e.event_date, e.start_time, e.end_time,
              e.venue, e.hours_credit, e.unit_number, e.status
       FROM events e
       LEFT JOIN event_signups s ON s.event_id = e.id AND s.volunteer_id = ?
       WHERE e.status = 'open'
         AND e.event_date >= CURRENT_DATE
         AND (e.unit_number IS NULL OR e.unit_number = ?)
         AND s.id IS NULL
       ORDER BY e.event_date ASC`,
      [volunteer.id, volunteer.unit_number]
    );

    // Past attended event titles/descriptions to reward continuity
    const [pastRows] = await db.query(
      `SELECT e.title, e.description
       FROM attendance a
       JOIN events e ON e.id = a.event_id
       WHERE a.volunteer_id = ? AND a.verified = TRUE`,
      [volunteer.id]
    );
    const pastTokens = new Set(
      pastRows.flatMap((p) => tokenize(`${p.title || ''} ${p.description || ''}`))
    );

    const deptSkillTokens = new Set([
      ...tokenize(volunteer.department),
      ...tokenize(volunteer.extra_curricular_skills)
    ]);

    let mediaRoles = volunteer.media_roles;
    if (typeof mediaRoles === 'string') {
      try {
        mediaRoles = JSON.parse(mediaRoles);
      } catch (e) {
        mediaRoles = [];
      }
    }
    const mediaKeywords = [
      'media', 'photo', 'photography', 'video', 'videography', 'poster', 'reel',
      'report', 'documentation', 'coverage', 'design', 'edit',
      ...(Array.isArray(mediaRoles) ? mediaRoles.flatMap(tokenize) : [])
    ];
    const leadershipKeywords = ['lead', 'leader', 'leadership', 'coordinator', 'orientation', 'camp', 'training', 'organize', 'volunteer'];

    const scored = events.map((ev) => {
      const text = `${ev.title || ''} ${ev.description || ''} ${ev.venue || ''}`.toLowerCase();
      const evTokens = tokenize(text);
      let score = 0;
      const reasons = [];

      if (ev.unit_number === volunteer.unit_number) {
        score += 40;
        reasons.push(`Matches your unit (${volunteer.unit_number})`);
      } else {
        score += 20;
        reasons.push('Open to all NSS units');
      }

      const deptMatch = evTokens.some((t) => deptSkillTokens.has(t));
      if (deptMatch) {
        score += 20;
        reasons.push('Aligns with your department or skills');
      }

      if (volunteer.interested_in_media === 'Yes' && mediaKeywords.some((kw) => text.includes(kw))) {
        score += 20;
        reasons.push('Fits your Media & Documentation interest');
      }

      if (volunteer.interested_in_leadership === 'Yes' && leadershipKeywords.some((kw) => text.includes(kw))) {
        score += 15;
        reasons.push('Matches your leadership interest');
      }

      if (pastTokens.size > 0 && evTokens.some((t) => pastTokens.has(t))) {
        score += 15;
        reasons.push('Builds on your past NSS attendance');
      }

      const hoursCredit = parseFloat(ev.hours_credit || 0);
      if (totalHours < requiredHours && hoursCredit > 0) {
        score += Math.min(10, Math.round(hoursCredit * 2));
        reasons.push(`Adds +${hoursCredit} hrs toward ${requiredHours}h goal`);
      }

      return {
        ...ev,
        event_date: formatYMD(ev.event_date),
        start_time: ev.start_time ? String(ev.start_time).slice(0, 5) : '',
        end_time: ev.end_time ? String(ev.end_time).slice(0, 5) : '',
        hours_credit: hoursCredit,
        score,
        reasons: reasons.slice(0, 3)
      };
    });

    scored.sort((a, b) => b.score - a.score || a.event_date.localeCompare(b.event_date));

    return res.json({
      success: true,
      recommendations: scored.slice(0, 5)
    });
  } catch (err) {
    console.error('Event Recommendations Error:', err);
    return res.status(500).json({ success: false, error: 'Failed to generate event recommendations.' });
  }
};
