const ExcelJS = require('exceljs');
const { maskAadhaar } = require('./crypto');

async function exportRegistrationsToExcel(registrations, res) {
  const year = new Date().getFullYear();
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(`NSS Volunteers ${year}`);

  worksheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Registration ID', key: 'registration_id', width: 25 },
    { header: 'Status', key: 'status', width: 16 },
    { header: 'NSS Unit', key: 'unit_number', width: 12 },
    { header: 'Full Name', key: 'applicant_name', width: 28 },
    { header: 'Univ Reg / App No', key: 'univ_reg_no', width: 22 },
    { header: 'Course', key: 'course', width: 18 },
    { header: 'Department', key: 'department', width: 35 },
    { header: 'Year of Study', key: 'year_of_study', width: 15 },
    { header: 'Email Address', key: 'email', width: 30 },
    { header: 'Contact Mobile', key: 'contact_number', width: 16 },
    { header: 'Alternate Contact', key: 'alt_contact_number', width: 16 },
    { header: 'Gender', key: 'gender', width: 12 },
    { header: 'Date of Birth', key: 'dob', width: 14 },
    { header: 'Age', key: 'age', width: 8 },
    { header: 'Blood Group', key: 'blood_group', width: 15 },
    { header: 'Aadhaar Number', key: 'aadhaar_number', width: 20 },
    { header: 'Native State', key: 'native_state', width: 22 },
    { header: 'Present Address', key: 'present_address', width: 35 },
    { header: 'Permanent Address', key: 'permanent_address', width: 35 },
    { header: 'Languages Spoken', key: 'languages_spoken', width: 30 },
    { header: 'Previous Volunteer', key: 'is_previous_volunteer', width: 18 },
    { header: 'Certificate File', key: 'certificate_path', width: 25 },
    { header: 'Media Team Interest', key: 'interested_in_media', width: 20 },
    { header: 'Media Roles', key: 'media_roles', width: 30 },
    { header: 'Extra Curricular Skills', key: 'extra_curricular_skills', width: 30 },
    { header: 'Interested in Leadership (NSS PU)', key: 'interested_in_leadership', width: 25 },
    { header: 'Declaration Accepted', key: 'declaration_accepted', width: 20 },
    { header: 'Submission Date', key: 'created_at', width: 20 }
  ];

  // Header Styling
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: '0F2042' }
  };
  worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

  registrations.forEach((reg, index) => {
    let languages = reg.languages_spoken;
    if (typeof languages === 'string') {
      try {
        const parsed = JSON.parse(languages);
        if (Array.isArray(parsed)) languages = parsed.join(', ');
      } catch (e) {}
    } else if (Array.isArray(languages)) {
      languages = languages.join(', ');
    }

    let roles = reg.media_roles;
    if (typeof roles === 'string') {
      try {
        const parsed = JSON.parse(roles);
        if (Array.isArray(parsed)) roles = parsed.join(', ');
      } catch (e) {}
    } else if (Array.isArray(roles)) {
      roles = roles.join(', ');
    }

    let formattedDob = reg.dob;
    if (reg.dob instanceof Date) {
      formattedDob = reg.dob.toISOString().split('T')[0];
    }

    let formattedCreatedAt = reg.created_at;
    if (reg.created_at instanceof Date) {
      formattedCreatedAt = reg.created_at.toLocaleString('en-IN');
    }

    worksheet.addRow({
      sno: index + 1,
      registration_id: reg.registration_id,
      status: reg.status || 'Active',
      unit_number: reg.unit_number,
      applicant_name: reg.applicant_name,
      univ_reg_no: reg.univ_reg_no,
      course: reg.course,
      department: reg.department,
      year_of_study: reg.year_of_study,
      email: reg.email,
      contact_number: reg.contact_number,
      alt_contact_number: reg.alt_contact_number || 'N/A',
      gender: reg.gender,
      dob: formattedDob,
      age: reg.age,
      blood_group: reg.blood_group,
      aadhaar_number: maskAadhaar(reg),
      native_state: reg.native_state,
      present_address: reg.present_address,
      permanent_address: reg.permanent_address,
      languages_spoken: languages || 'N/A',
      is_previous_volunteer: reg.is_previous_volunteer,
      certificate_path: reg.certificate_path || 'None',
      interested_in_media: reg.interested_in_media || 'No',
      media_roles: roles || 'N/A',
      extra_curricular_skills: reg.extra_curricular_skills || 'None',
      interested_in_leadership: reg.interested_in_leadership || 'No',
      declaration_accepted: reg.declaration_accepted ? 'Yes' : 'No',
      created_at: formattedCreatedAt
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Pondicherry_University_NSS_Registrations_${year}.xlsx"`);

  await workbook.xlsx.write(res);
  res.end();
}

async function exportStatusRegistrationsToExcel(registrations, status, res, unit = null) {
  const year = new Date().getFullYear();
  const workbook = new ExcelJS.Workbook();
  const statusConfig = {
    Selected: {
      sheetName: `Selected NSS Volunteers ${year}`,
      headerColor: '16A34A',
      prefix: 'Selected_NSS_Volunteers'
    },
    Rejected: {
      sheetName: `Rejected NSS Applicants ${year}`,
      headerColor: 'DC2626',
      prefix: 'Rejected_NSS_Volunteers'
    },
    Active: {
      sheetName: `Active Under Review NSS ${year}`,
      headerColor: '0284C7',
      prefix: 'Active_Under_Review_NSS_Volunteers'
    }
  };
  const cfg = statusConfig[status] || {
    sheetName: `Volunteers ${year}`,
    headerColor: '0F2042',
    prefix: 'NSS_Volunteers'
  };
  const safeUnit = statusConfig[status] && unit ? `_${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
  const sheetName = cfg.sheetName;
  const headerColor = cfg.headerColor;
  const filename = `${cfg.prefix}${safeUnit}_${year}.xlsx`;

  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Registration ID', key: 'registration_id', width: 25 },
    { header: 'Selection Status', key: 'status', width: 18 },
    { header: 'NSS Unit', key: 'unit_number', width: 12 },
    { header: 'Full Name', key: 'applicant_name', width: 28 },
    { header: 'Univ Reg / App No', key: 'univ_reg_no', width: 22 },
    { header: 'Course', key: 'course', width: 18 },
    { header: 'Department', key: 'department', width: 35 },
    { header: 'Year of Study', key: 'year_of_study', width: 15 },
    { header: 'Email Address', key: 'email', width: 30 },
    { header: 'Contact Mobile', key: 'contact_number', width: 16 },
    { header: 'Alternate Contact', key: 'alt_contact_number', width: 16 },
    { header: 'Gender', key: 'gender', width: 12 },
    { header: 'Date of Birth', key: 'dob', width: 14 },
    { header: 'Age', key: 'age', width: 8 },
    { header: 'Blood Group', key: 'blood_group', width: 15 },
    { header: 'Aadhaar Number', key: 'aadhaar_number', width: 20 },
    { header: 'Native State', key: 'native_state', width: 22 },
    { header: 'Present Address', key: 'present_address', width: 35 },
    { header: 'Permanent Address', key: 'permanent_address', width: 35 },
    { header: 'Languages Spoken', key: 'languages_spoken', width: 30 },
    { header: 'Previous Volunteer', key: 'is_previous_volunteer', width: 18 },
    { header: 'Media Team Interest', key: 'interested_in_media', width: 20 },
    { header: 'Media Roles', key: 'media_roles', width: 30 },
    { header: 'Extra Curricular Skills', key: 'extra_curricular_skills', width: 30 },
    { header: 'Interested in Leadership (NSS PU)', key: 'interested_in_leadership', width: 25 },
    { header: 'Submission Date', key: 'created_at', width: 20 }
  ];

  // Header Styling
  worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: headerColor }
  };
  worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };

  registrations.forEach((reg, index) => {
    let languages = reg.languages_spoken;
    if (typeof languages === 'string') {
      try {
        const parsed = JSON.parse(languages);
        if (Array.isArray(parsed)) languages = parsed.join(', ');
      } catch (e) {}
    } else if (Array.isArray(languages)) {
      languages = languages.join(', ');
    }

    let roles = reg.media_roles;
    if (typeof roles === 'string') {
      try {
        const parsed = JSON.parse(roles);
        if (Array.isArray(parsed)) roles = parsed.join(', ');
      } catch (e) {}
    } else if (Array.isArray(roles)) {
      roles = roles.join(', ');
    }

    let formattedDob = reg.dob;
    if (reg.dob instanceof Date) {
      formattedDob = reg.dob.toISOString().split('T')[0];
    }

    let formattedCreatedAt = reg.created_at;
    if (reg.created_at instanceof Date) {
      formattedCreatedAt = reg.created_at.toLocaleString('en-IN');
    }

    worksheet.addRow({
      sno: index + 1,
      registration_id: reg.registration_id,
      status: reg.status,
      unit_number: reg.unit_number,
      applicant_name: reg.applicant_name,
      univ_reg_no: reg.univ_reg_no,
      course: reg.course,
      department: reg.department,
      year_of_study: reg.year_of_study,
      email: reg.email,
      contact_number: reg.contact_number,
      alt_contact_number: reg.alt_contact_number || 'N/A',
      gender: reg.gender,
      dob: formattedDob,
      age: reg.age,
      blood_group: reg.blood_group,
      aadhaar_number: maskAadhaar(reg),
      native_state: reg.native_state,
      present_address: reg.present_address,
      permanent_address: reg.permanent_address,
      languages_spoken: languages || 'N/A',
      is_previous_volunteer: reg.is_previous_volunteer,
      interested_in_media: reg.interested_in_media || 'No',
      media_roles: roles || 'N/A',
      extra_curricular_skills: reg.extra_curricular_skills || 'None',
      interested_in_leadership: reg.interested_in_leadership || 'No',
      created_at: formattedCreatedAt
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  await workbook.xlsx.write(res);
  res.end();
}

async function exportSelectedRegistrationsToExcel(registrations, res, unit = null) {
  return exportStatusRegistrationsToExcel(registrations, 'Selected', res, unit);
}

async function exportRejectedRegistrationsToExcel(registrations, res, unit = null) {
  return exportStatusRegistrationsToExcel(registrations, 'Rejected', res, unit);
}

async function exportActiveRegistrationsToExcel(registrations, res, unit = null) {
  return exportStatusRegistrationsToExcel(registrations, 'Active', res, unit);
}

async function exportEventAttendanceToExcel(event, rows, res) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Event Attendance');

  sheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Registration ID', key: 'reg_code', width: 22 },
    { header: 'Univ Reg No', key: 'univ_reg_no', width: 20 },
    { header: 'Volunteer Name', key: 'volunteer_name', width: 28 },
    { header: 'Email', key: 'volunteer_email', width: 28 },
    { header: 'Unit', key: 'unit_number', width: 12 },
    { header: 'Department', key: 'department', width: 32 },
    { header: 'Check-in Time', key: 'checkin_time', width: 22 },
    { header: 'Method', key: 'method', width: 12 },
    { header: 'Verified', key: 'verified', width: 12 }
  ];

  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F2042' } };

  rows.forEach((r, idx) => {
    sheet.addRow({
      sno: idx + 1,
      reg_code: r.reg_code,
      univ_reg_no: r.univ_reg_no,
      volunteer_name: r.volunteer_name,
      volunteer_email: r.volunteer_email,
      unit_number: r.unit_number,
      department: r.department,
      checkin_time: r.checkin_time ? new Date(r.checkin_time).toLocaleString('en-IN') : 'Not Checked In',
      method: r.method || '-',
      verified: r.verified ? 'Verified' : r.checkin_time ? 'Pending' : 'Absent'
    });
  });

  const safeTitle = String(event.title || 'Event').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Attendance_${safeTitle}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

async function exportVolunteerHoursToExcel(volunteers, res, unit = null) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Volunteer Hours');

  sheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Registration ID', key: 'reg_code', width: 22 },
    { header: 'Univ Reg No', key: 'univ_reg_no', width: 20 },
    { header: 'Volunteer Name', key: 'name', width: 28 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Unit', key: 'unit_number', width: 12 },
    { header: 'Department', key: 'department', width: 32 },
    { header: 'Year of Study', key: 'year_of_study', width: 15 },
    { header: 'Verified Events', key: 'events_attended', width: 16 },
    { header: 'Conducted Events', key: 'events_conducted', width: 16 },
    { header: 'Attendance %', key: 'attendance_percentage', width: 15 },
    { header: 'Total Hours', key: 'total_hours', width: 14 },
    { header: 'Status', key: 'status', width: 14 }
  ];

  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F2042' } };

  volunteers.forEach((v, idx) => {
    sheet.addRow({
      sno: idx + 1,
      reg_code: v.reg_code,
      univ_reg_no: v.univ_reg_no,
      name: v.name,
      email: v.email,
      unit_number: v.unit_number,
      department: v.department,
      year_of_study: v.year_of_study,
      events_attended: parseInt(v.events_attended || 0, 10),
      events_conducted: parseInt(v.events_conducted || 0, 10),
      attendance_percentage:
        v.attendance_percentage !== undefined && v.attendance_percentage !== null
          ? `${v.attendance_percentage}%`
          : '0%',
      total_hours: parseFloat(v.total_hours || 0),
      status: v.status
    });
  });

  const suffix = unit ? `_${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="Volunteer_Hours${suffix}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

async function exportUnitReportToExcel(summaryRows, volunteers, res, unit = null) {
  const workbook = new ExcelJS.Workbook();
  const summarySheet = workbook.addWorksheet('Unit Summary');
  summarySheet.columns = [
    { header: 'NSS Unit', key: 'unit_number', width: 14 },
    { header: 'Active Registrations', key: 'active_regs', width: 20 },
    { header: 'Selected Volunteers', key: 'selected_vols', width: 20 },
    { header: 'Total Service Hours', key: 'total_hours', width: 20 },
    { header: 'Events Held', key: 'events_count', width: 15 }
  ];
  summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  summarySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '0F2042' } };
  summaryRows.forEach((r) => summarySheet.addRow(r));

  const volSheet = workbook.addWorksheet('Volunteers Breakdown');
  volSheet.columns = [
    { header: 'S.No', key: 'sno', width: 8 },
    { header: 'Registration ID', key: 'reg_code', width: 22 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Unit', key: 'unit_number', width: 12 },
    { header: 'Department', key: 'department', width: 32 },
    { header: 'Total Hours', key: 'total_hours', width: 14 },
    { header: 'Status', key: 'status', width: 14 }
  ];
  volSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' } };
  volSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '16A34A' } };
  volunteers.forEach((v, idx) => {
    volSheet.addRow({
      sno: idx + 1,
      reg_code: v.reg_code,
      name: v.name,
      unit_number: v.unit_number,
      department: v.department,
      total_hours: parseFloat(v.total_hours || 0),
      status: v.status
    });
  });

  const suffix = unit ? `_${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}` : '_All_Units';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="NSS_Unit_Report${suffix}.xlsx"`);
  await workbook.xlsx.write(res);
  res.end();
}

module.exports = { 
  exportRegistrationsToExcel, 
  exportSelectedRegistrationsToExcel,
  exportRejectedRegistrationsToExcel,
  exportActiveRegistrationsToExcel,
  exportStatusRegistrationsToExcel,
  exportEventAttendanceToExcel,
  exportVolunteerHoursToExcel,
  exportUnitReportToExcel
};
