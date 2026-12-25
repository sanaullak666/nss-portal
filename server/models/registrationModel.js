const db = require('../config/database');
const {
  encryptAadhaar,
  hashAadhaar,
  getAadhaarLast4,
  maskAadhaar,
  normalizeAadhaar
} = require('../utils/crypto');

function sanitizeRegistration(row) {
  if (!row) return null;
  const masked = maskAadhaar(row);
  const { certificate_data, ...rest } = row;
  return {
    ...rest,
    has_certificate: Boolean(row.certificate_path || certificate_data),
    aadhaar_masked: masked,
    aadhaar_number: masked
  };
}

function sanitizeRegistrations(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map(sanitizeRegistration);
}

class RegistrationModel {
  static async create(data, { status = 'Active', client = null, returnRow = false } = {}) {
    const cleanAadhaar = normalizeAadhaar(data.aadhaar_number);
    const aadhaarEncrypted = encryptAadhaar(cleanAadhaar);
    const aadhaarHash = hashAadhaar(cleanAadhaar);
    const aadhaarLast4 = getAadhaarLast4(cleanAadhaar);
    const safeStatus = ['Active', 'Selected', 'Rejected'].includes(status) ? status : 'Active';

    const insertQuery = `
      INSERT INTO registrations (
        registration_id, unit_number, department, course, year_of_study,
        applicant_name, univ_reg_no, email, contact_number, alt_contact_number,
        gender, dob, age, blood_group, aadhaar_number, aadhaar_hash, aadhaar_last4,
        native_state, present_address, permanent_address, is_same_address, languages_spoken,
        is_previous_volunteer, certificate_path, certificate_data, certificate_mimetype,
        interested_in_media, media_roles, extra_curricular_skills, interested_in_leadership,
        declaration_accepted, status, batch
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33
      )
      RETURNING *
    `;

    const values = [
      data.registration_id,
      data.unit_number,
      data.department,
      data.course,
      data.year_of_study,
      data.applicant_name,
      data.univ_reg_no,
      data.email,
      data.contact_number,
      data.alt_contact_number || null,
      data.gender,
      data.dob,
      data.age,
      data.blood_group,
      aadhaarEncrypted,
      aadhaarHash,
      aadhaarLast4,
      data.native_state,
      data.present_address,
      data.permanent_address,
      data.is_same_address ? 1 : 0,
      typeof data.languages_spoken === 'string' ? data.languages_spoken : JSON.stringify(data.languages_spoken || []),
      data.is_previous_volunteer,
      data.certificate_path || null,
      data.certificate_data || null,
      data.certificate_mimetype || null,
      data.interested_in_media || 'No',
      typeof data.media_roles === 'string' ? data.media_roles : JSON.stringify(data.media_roles || []),
      data.extra_curricular_skills ? data.extra_curricular_skills.trim() : null,
      data.interested_in_leadership || 'No',
      data.declaration_accepted ? 1 : 0,
      safeStatus,
      data.batch || null
    ];

    const executor = client || db.pool;
    const result = await executor.query(insertQuery, values);
    const createdRow = result.rows[0];
    return returnRow ? sanitizeRegistration(createdRow) : createdRow.id;
  }

  static async findById(id, scopedUnit = null) {
    let sql = `
      SELECT r.id, r.registration_id, r.unit_number, r.department, r.course, r.year_of_study,
             r.applicant_name, r.univ_reg_no, r.email, r.contact_number, r.alt_contact_number,
             r.gender, r.dob, r.age, r.blood_group, r.aadhaar_last4, r.native_state,
             r.present_address, r.permanent_address, r.is_same_address, r.languages_spoken,
             r.is_previous_volunteer, r.certificate_path, r.certificate_mimetype,
             r.interested_in_media, r.media_roles, r.extra_curricular_skills,
             r.interested_in_leadership, r.declaration_accepted, r.status, r.created_at, r.updated_at,
             COALESCE(v.batch, r.batch) AS batch,
             v.id AS volunteer_id, v.user_id AS volunteer_user_id, v.status AS volunteer_status,
             u.status AS volunteer_user_status,
             v.total_hours AS volunteer_total_hours, v.credentials_email_sent
      FROM registrations r
      LEFT JOIN volunteers v ON v.registration_id = r.id
      LEFT JOIN users u ON u.id = v.user_id
      WHERE r.id = ?
    `;
    const params = [id];
    if (scopedUnit) {
      sql += ' AND r.unit_number = ?';
      params.push(scopedUnit);
    }
    sql += ' LIMIT 1';
    const [rows] = await db.query(sql, params);
    return sanitizeRegistration(rows[0] || null);
  }

  static async findByRegistrationId(registrationId) {
    if (!registrationId) return null;
    const cleanId = registrationId.trim();
    const [rows] = await db.query(
      'SELECT * FROM registrations WHERE registration_id = ? OR LOWER(registration_id) = LOWER(?) LIMIT 1',
      [cleanId, cleanId]
    );
    return sanitizeRegistration(rows[0] || null);
  }

  static async findByUnivRegNo(univRegNo, excludeId = null) {
    if (!univRegNo) return null;
    let sql = "SELECT * FROM registrations WHERE univ_reg_no = ? AND status = 'Active'";
    const params = [univRegNo.trim().toUpperCase()];
    if (excludeId) {
      sql += ' AND id != ?';
      params.push(excludeId);
    }
    sql += ' LIMIT 1';
    const [rows] = await db.query(sql, params);
    return sanitizeRegistration(rows[0] || null);
  }

  static async findByEmail(email, excludeId = null) {
    if (!email) return null;
    let sql = "SELECT * FROM registrations WHERE email = ? AND status = 'Active'";
    const params = [email.trim().toLowerCase()];
    if (excludeId) {
      sql += ' AND id != ?';
      params.push(excludeId);
    }
    sql += ' LIMIT 1';
    const [rows] = await db.query(sql, params);
    return sanitizeRegistration(rows[0] || null);
  }

  static async findByAadhaar(aadhaarNumber, excludeId = null) {
    if (!aadhaarNumber) return null;
    const aHash = hashAadhaar(aadhaarNumber);
    if (!aHash) return null;
    let sql = "SELECT * FROM registrations WHERE aadhaar_hash = ? AND status = 'Active'";
    const params = [aHash];
    if (excludeId) {
      sql += ' AND id != ?';
      params.push(excludeId);
    }
    sql += ' LIMIT 1';
    const [rows] = await db.query(sql, params);
    return sanitizeRegistration(rows[0] || null);
  }

  static async findActiveDuplicates({ univRegNo = '', email = '', aadhaarNumber = '', excludeId = null } = {}) {
    const cleanRegNo = univRegNo ? univRegNo.trim().toUpperCase() : '';
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    const aHash = aadhaarNumber ? hashAadhaar(aadhaarNumber) : null;

    const conditions = [];
    const params = [];
    if (cleanRegNo) {
      conditions.push('univ_reg_no = ?');
      params.push(cleanRegNo);
    }
    if (cleanEmail) {
      conditions.push('LOWER(email) = ?');
      params.push(cleanEmail);
    }
    if (aHash) {
      conditions.push('aadhaar_hash = ?');
      params.push(aHash);
    }

    if (conditions.length === 0) {
      return { univRegNoTaken: false, emailTaken: false, aadhaarTaken: false };
    }

    let sql = `SELECT univ_reg_no, LOWER(email) AS email, aadhaar_hash
               FROM registrations
               WHERE status = 'Active' AND (${conditions.join(' OR ')})`;
    if (excludeId) {
      sql += ' AND id != ?';
      params.push(excludeId);
    }
    const [rows] = await db.query(sql, params);
    return {
      univRegNoTaken: Boolean(cleanRegNo && rows.some((r) => String(r.univ_reg_no || '').toUpperCase() === cleanRegNo)),
      emailTaken: Boolean(cleanEmail && rows.some((r) => String(r.email || '').toLowerCase() === cleanEmail)),
      aadhaarTaken: Boolean(aHash && rows.some((r) => r.aadhaar_hash === aHash))
    };
  }

  static async searchActive(query) {
    const q = query.trim();
    const aadhaarHash = /^\d{12}$/.test(q) ? hashAadhaar(q) : '__no_aadhaar_match__';
    const [rows] = await db.query(
      `SELECT * FROM registrations 
       WHERE (registration_id = ? OR univ_reg_no = ? OR email = ? OR contact_number = ? OR aadhaar_hash = ?)
         AND status IN ('Active', 'Selected', 'Rejected') 
       LIMIT 1`,
      [q, q, q, q, aadhaarHash]
    );
    return sanitizeRegistration(rows[0] || null);
  }

  static async updateStatus(id, newStatus) {
    if (!['Active', 'Selected', 'Rejected'].includes(newStatus)) return false;
    const [result] = await db.query("UPDATE registrations SET status = ? WHERE id = ?", [newStatus, id]);
    return result.affectedRows > 0;
  }

  static async update(id, data) {
    const cleanNewAadhaar = data.aadhaar_number ? normalizeAadhaar(data.aadhaar_number) : '';
    const hasNewAadhaar = /^\d{12}$/.test(cleanNewAadhaar);

    let aadhaarSetClause = '';
    const aadhaarParams = [];
    if (hasNewAadhaar) {
      aadhaarSetClause = ', aadhaar_number = ?, aadhaar_hash = ?, aadhaar_last4 = ?';
      aadhaarParams.push(
        encryptAadhaar(cleanNewAadhaar),
        hashAadhaar(cleanNewAadhaar),
        getAadhaarLast4(cleanNewAadhaar)
      );
    }

    let certSetClause = '';
    const certParams = [];
    if (data.certificate_data) {
      certSetClause = ', certificate_path = ?, certificate_data = ?, certificate_mimetype = ?';
      certParams.push(
        data.certificate_path || null,
        data.certificate_data,
        data.certificate_mimetype || null
      );
    } else if (data.clear_certificate) {
      certSetClause = ', certificate_path = NULL, certificate_data = NULL, certificate_mimetype = NULL';
    }

    const query = `
      UPDATE registrations SET
        applicant_name = ?,
        univ_reg_no = ?,
        email = ?,
        contact_number = ?,
        alt_contact_number = ?,
        department = ?,
        course = ?,
        year_of_study = ?,
        unit_number = ?,
        gender = ?,
        dob = ?,
        age = ?,
        blood_group = ?,
        native_state = ?,
        present_address = ?,
        permanent_address = ?,
        is_same_address = ?,
        languages_spoken = ?,
        is_previous_volunteer = ?,
        interested_in_media = ?,
        media_roles = ?,
        extra_curricular_skills = ?,
        interested_in_leadership = ?,
        updated_at = CURRENT_TIMESTAMP
        ${aadhaarSetClause}
        ${certSetClause}
      WHERE id = ?
    `;

    const values = [
      data.applicant_name,
      data.univ_reg_no,
      data.email,
      data.contact_number,
      data.alt_contact_number || null,
      data.department,
      data.course,
      data.year_of_study,
      data.unit_number,
      data.gender,
      data.dob,
      data.age,
      data.blood_group,
      data.native_state,
      data.present_address,
      data.permanent_address,
      data.is_same_address ? 1 : 0,
      typeof data.languages_spoken === 'string' ? data.languages_spoken : JSON.stringify(data.languages_spoken || []),
      data.is_previous_volunteer,
      data.interested_in_media || 'No',
      typeof data.media_roles === 'string' ? data.media_roles : JSON.stringify(data.media_roles || []),
      data.extra_curricular_skills ? data.extra_curricular_skills.trim() : null,
      data.interested_in_leadership || 'No',
      ...aadhaarParams,
      ...certParams,
      id
    ];

    const [result] = await db.query(query, values);
    return result.affectedRows > 0;
  }

  static async softDelete(id) {
    return await this.hardDelete(id);
  }

  static async hardDelete(id) {
    const [result] = await db.query('DELETE FROM registrations WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async findAllFiltered({ statusFilter, excludeSelected = false, batch = '', unit, department, course, year_of_study, gender, is_previous_volunteer, interested_in_media, interested_in_leadership, search, page = 1, limit = 15 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 15);
    const offset = (pageNum - 1) * limitNum;
    let whereClauses = [];
    let queryParams = [];
    const shouldExcludeSelected =
      excludeSelected === true || excludeSelected === 'true' || excludeSelected === '1';

    if (statusFilter && ['Active', 'Selected', 'Rejected'].includes(statusFilter)) {
      if (shouldExcludeSelected && statusFilter === 'Selected') {
        whereClauses.push('1 = 0');
      } else {
        whereClauses.push('r.status = ?');
        queryParams.push(statusFilter);
      }
    } else if (shouldExcludeSelected) {
      whereClauses.push("r.status IN ('Active', 'Rejected')");
    } else {
      whereClauses.push("r.status IN ('Active', 'Selected', 'Rejected')");
    }

    if (batch) {
      whereClauses.push('COALESCE(v.batch, r.batch) = ?');
      queryParams.push(batch);
    }

    if (unit) { whereClauses.push('r.unit_number = ?'); queryParams.push(unit); }
    if (department) { whereClauses.push('r.department = ?'); queryParams.push(department); }
    if (course) { whereClauses.push('r.course = ?'); queryParams.push(course); }
    if (year_of_study) { whereClauses.push('r.year_of_study = ?'); queryParams.push(year_of_study); }
    if (gender) { whereClauses.push('r.gender = ?'); queryParams.push(gender); }
    if (is_previous_volunteer) { whereClauses.push('r.is_previous_volunteer = ?'); queryParams.push(is_previous_volunteer); }
    if (interested_in_media) { whereClauses.push('r.interested_in_media = ?'); queryParams.push(interested_in_media); }
    if (interested_in_leadership) { whereClauses.push('r.interested_in_leadership = ?'); queryParams.push(interested_in_leadership); }

    if (search && search.trim()) {
      const cleanSearch = search.trim();
      const term = `%${cleanSearch}%`;
      const exactAadhaarHash = /^\d{12}$/.test(cleanSearch) ? hashAadhaar(cleanSearch) : '__no_aadhaar_match__';
      whereClauses.push('(r.applicant_name ILIKE ? OR r.univ_reg_no ILIKE ? OR r.registration_id ILIKE ? OR r.email ILIKE ? OR r.contact_number ILIKE ? OR r.aadhaar_last4 = ? OR r.aadhaar_hash = ? OR r.department ILIKE ? OR r.extra_curricular_skills ILIKE ?)');
      queryParams.push(term, term, term, term, term, cleanSearch, exactAadhaarHash, term, term);
    }

    const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
    const statsWhereSql = unit ? 'WHERE unit_number = ?' : '';
    const statsParams = unit ? [unit] : [];

    const [[countRows], [registrations], [statusCountRows], [batchRows]] = await Promise.all([
      db.query(
        `SELECT COUNT(*) as "totalCount" FROM registrations r LEFT JOIN volunteers v ON v.registration_id = r.id ${whereSQL}`,
        queryParams
      ),
      db.query(
        `SELECT r.id, r.registration_id, r.unit_number, r.department, r.course, r.year_of_study,
                r.applicant_name, r.univ_reg_no, r.email, r.contact_number, r.alt_contact_number,
                r.gender, r.dob, r.age, r.blood_group, r.aadhaar_last4, r.native_state,
                r.present_address, r.permanent_address, r.is_same_address, r.languages_spoken,
                r.is_previous_volunteer, r.certificate_path, r.certificate_mimetype,
                r.interested_in_media, r.media_roles, r.extra_curricular_skills,
                r.interested_in_leadership, r.declaration_accepted, r.status, r.created_at, r.updated_at,
                COALESCE(v.batch, r.batch) AS batch,
                CASE WHEN lv.uid IS NOT NULL THEN TRUE ELSE FALSE END AS is_legacy_uid,
                v.id AS volunteer_id, v.user_id AS volunteer_user_id, v.status AS volunteer_status,
                u.status AS volunteer_user_status,
                v.total_hours AS volunteer_total_hours, v.credentials_email_sent
         FROM registrations r
         LEFT JOIN volunteers v ON v.registration_id = r.id
         LEFT JOIN users u ON u.id = v.user_id
         LEFT JOIN legacy_volunteers lv ON lv.uid = r.registration_id
         ${whereSQL}
         ORDER BY r.created_at ASC, r.id ASC
         LIMIT ? OFFSET ?`,
        [...queryParams, limitNum, offset]
      ),
      db.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'Selected')::int AS selected_count,
           COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected_count,
           COUNT(*) FILTER (WHERE status = 'Active')::int AS active_count
         FROM registrations ${statsWhereSql}`,
        statsParams
      ),
      db.query(
        "SELECT DISTINCT COALESCE(v.batch, r.batch) AS batch FROM registrations r LEFT JOIN volunteers v ON v.registration_id = r.id WHERE COALESCE(v.batch, r.batch) IS NOT NULL ORDER BY batch DESC"
      )
    ]);

    const totalCount = parseInt(countRows[0]?.totalCount || countRows[0]?.totalcount || 0, 10);
    const sc = statusCountRows[0] || {};

    return {
      registrations: sanitizeRegistrations(registrations),
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum) || 1,
      currentPage: pageNum,
      batches: batchRows.map((b) => b.batch).filter(Boolean),
      selectionStats: {
        totalSelected: parseInt(sc.selected_count || 0, 10),
        totalRejected: parseInt(sc.rejected_count || 0, 10),
        totalActive: parseInt(sc.active_count || 0, 10)
      }
    };
  }

  static async findForSelectionFiltered({ selectionStatus, unit, department, course, search, page = 1, limit = 15 }) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 15);
    const offset = (pageNum - 1) * limitNum;

    let whereClauses = [];
    let queryParams = [];

    if (selectionStatus && ['Active', 'Selected', 'Rejected'].includes(selectionStatus)) {
      whereClauses.push('status = ?');
      queryParams.push(selectionStatus);
    } else {
      whereClauses.push("status IN ('Active', 'Selected', 'Rejected')");
    }

    if (unit) { whereClauses.push('unit_number = ?'); queryParams.push(unit); }
    if (department) { whereClauses.push('department = ?'); queryParams.push(department); }
    if (course) { whereClauses.push('course = ?'); queryParams.push(course); }

    if (search && search.trim()) {
      whereClauses.push('(applicant_name ILIKE ? OR univ_reg_no ILIKE ? OR registration_id ILIKE ? OR email ILIKE ? OR contact_number ILIKE ? OR department ILIKE ?)');
      const term = `%${search.trim()}%`;
      queryParams.push(term, term, term, term, term, term);
    }

    const whereSQL = `WHERE ${whereClauses.join(' AND ')}`;
    const statsWhereSql = unit ? 'WHERE unit_number = ?' : '';
    const statsParams = unit ? [unit] : [];

    const [[countRows], [registrations], [statusCountRows]] = await Promise.all([
      db.query(`SELECT COUNT(*) as "totalCount" FROM registrations ${whereSQL}`, queryParams),
      db.query(
        `SELECT * FROM registrations ${whereSQL} ORDER BY created_at ASC, id ASC LIMIT ? OFFSET ?`,
        [...queryParams, limitNum, offset]
      ),
      db.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'Selected')::int AS selected_count,
           COUNT(*) FILTER (WHERE status = 'Rejected')::int AS rejected_count,
           COUNT(*) FILTER (WHERE status = 'Active')::int AS active_count
         FROM registrations ${statsWhereSql}`,
        statsParams
      )
    ]);

    const totalCount = parseInt(countRows[0]?.totalCount || countRows[0]?.totalcount || 0, 10);
    const sc = statusCountRows[0] || {};

    return {
      registrations: sanitizeRegistrations(registrations),
      totalCount,
      totalPages: Math.ceil(totalCount / limitNum) || 1,
      currentPage: pageNum,
      selectionStats: {
        totalSelected: parseInt(sc.selected_count || 0, 10),
        totalRejected: parseInt(sc.rejected_count || 0, 10),
        totalActive: parseInt(sc.active_count || 0, 10)
      }
    };
  }

  static async getAllForExport(unit = null) {
    let sql = "SELECT * FROM registrations WHERE status IN ('Active', 'Selected', 'Rejected')";
    const params = [];
    if (unit) {
      sql += ' AND unit_number = ?';
      params.push(unit);
    }
    sql += ' ORDER BY created_at ASC, id ASC';
    const [registrations] = await db.query(sql, params);
    return sanitizeRegistrations(registrations);
  }

  static async getSelectedForExport(unit = null) {
    let sql = "SELECT * FROM registrations WHERE status = 'Selected'";
    const params = [];
    if (unit) {
      sql += " AND unit_number = ?";
      params.push(unit);
    }
    sql += " ORDER BY created_at ASC, id ASC";
    const [registrations] = await db.query(sql, params);
    return sanitizeRegistrations(registrations);
  }

  static async getRejectedForExport(unit = null) {
    let sql = "SELECT * FROM registrations WHERE status = 'Rejected'";
    const params = [];
    if (unit) {
      sql += " AND unit_number = ?";
      params.push(unit);
    }
    sql += " ORDER BY created_at ASC, id ASC";
    const [registrations] = await db.query(sql, params);
    return sanitizeRegistrations(registrations);
  }

  static async getActiveForExport(unit = null) {
    let sql = "SELECT * FROM registrations WHERE status = 'Active'";
    const params = [];
    if (unit) {
      sql += " AND unit_number = ?";
      params.push(unit);
    }
    sql += " ORDER BY created_at ASC, id ASC";
    const [registrations] = await db.query(sql, params);
    return sanitizeRegistrations(registrations);
  }

  static async getDashboardStats() {
    const [r1] = await db.query("SELECT COUNT(*) as \"totalRegistrations\" FROM registrations WHERE status IN ('Active', 'Selected')");
    const [r2] = await db.query("SELECT COUNT(*) as \"todayRegistrations\" FROM registrations WHERE status IN ('Active', 'Selected') AND DATE(created_at) = CURRENT_DATE");
    const [r3] = await db.query("SELECT COUNT(DISTINCT unit_number) as \"totalUnits\" FROM registrations WHERE status IN ('Active', 'Selected')");
    const [r4] = await db.query("SELECT COUNT(*) as \"totalMediaInterested\" FROM registrations WHERE status IN ('Active', 'Selected') AND interested_in_media = 'Yes'");
    const [r5] = await db.query("SELECT COUNT(*) as \"totalPreviousVolunteers\" FROM registrations WHERE status IN ('Active', 'Selected') AND is_previous_volunteer = 'Yes'");
    const [r6] = await db.query("SELECT COUNT(*) as \"totalLeadershipInterested\" FROM registrations WHERE status IN ('Active', 'Selected') AND interested_in_leadership = 'Yes'");

    const totalRegistrations = parseInt(r1[0]?.totalRegistrations || r1[0]?.totalregistrations || 0, 10);
    const todayRegistrations = parseInt(r2[0]?.todayRegistrations || r2[0]?.todayregistrations || 0, 10);
    const totalUnits = parseInt(r3[0]?.totalUnits || r3[0]?.totalunits || 0, 10);
    const totalMediaInterested = parseInt(r4[0]?.totalMediaInterested || r4[0]?.totalmediainterested || 0, 10);
    const totalPreviousVolunteers = parseInt(r5[0]?.totalPreviousVolunteers || r5[0]?.totalpreviousvolunteers || 0, 10);
    const totalLeadershipInterested = parseInt(r6[0]?.totalLeadershipInterested || r6[0]?.totalleadershipinterested || 0, 10);

    const [unitCounts] = await db.query("SELECT unit_number, COUNT(*) as count FROM registrations WHERE status IN ('Active', 'Selected') GROUP BY unit_number ORDER BY unit_number");
    const [genderCounts] = await db.query("SELECT gender, COUNT(*) as count FROM registrations WHERE status IN ('Active', 'Selected') GROUP BY gender");
    const [yearCounts] = await db.query("SELECT year_of_study, COUNT(*) as count FROM registrations WHERE status IN ('Active', 'Selected') GROUP BY year_of_study");
    const [courseCounts] = await db.query("SELECT course, COUNT(*) as count FROM registrations WHERE status IN ('Active', 'Selected') GROUP BY course ORDER BY count DESC LIMIT 10");
    const [deptCounts] = await db.query("SELECT department, COUNT(*) as count FROM registrations WHERE status IN ('Active', 'Selected') GROUP BY department ORDER BY count DESC LIMIT 10");
    const [recentRegistrations] = await db.query("SELECT * FROM registrations WHERE status IN ('Active', 'Selected', 'Rejected') ORDER BY created_at DESC, id DESC LIMIT 5");

    const [selectedRows] = await db.query("SELECT COUNT(*) as count FROM registrations WHERE status = 'Selected'");
    const [rejectedRows] = await db.query("SELECT COUNT(*) as count FROM registrations WHERE status = 'Rejected'");
    const [activeRows] = await db.query("SELECT COUNT(*) as count FROM registrations WHERE status = 'Active'");

    return {
      stats: {
        totalRegistrations,
        todayRegistrations,
        totalUnits,
        totalMediaInterested,
        totalPreviousVolunteers,
        totalLeadershipInterested
      },
      chartData: {
        unitCounts,
        genderCounts,
        yearCounts,
        courseCounts,
        deptCounts
      },
      recentRegistrations: sanitizeRegistrations(recentRegistrations),
      selectionStats: {
        totalSelected: parseInt(selectedRows[0]?.count || 0, 10),
        totalRejected: parseInt(rejectedRows[0]?.count || 0, 10),
        totalActive: parseInt(activeRows[0]?.count || 0, 10)
      }
    };
  }
}

module.exports = RegistrationModel;
