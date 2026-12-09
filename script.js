/**
 * EduManage - Educational Management System
 * script.js
 * -------------------------------------------------
 * Vanilla JS frontend prototype with localStorage persistence.
 * Roles: superadmin, admin, teacher, student
 */

(() => {
  'use strict';

  // --------------------------------------------------
  // CONSTANTS & UTILITIES
  // --------------------------------------------------
  const STORAGE_KEY = 'edumanage_data_v1';
  const SESSION_KEY = 'edumanage_session_v1';

  const ROLE_LABELS = {
    superadmin: 'Super Admin',
    admin: 'Administrator',
    teacher: 'Teacher',
    student: 'Student'
  };

  const PERMISSIONS = {
    superadmin: new Set([
      'manage_admins', 'manage_teachers', 'manage_students', 'manage_groups',
      'view_teachers', 'view_students', 'view_groups',
      'manage_homework', 'manage_attendance', 'manage_results',
      'view_homework', 'view_attendance', 'view_results', 'view_profile'
    ]),
    admin: new Set([
      'manage_teachers', 'manage_students', 'manage_groups',
      'view_teachers', 'view_students', 'view_groups',
      'view_homework', 'view_attendance', 'view_results', 'view_profile'
    ]),
    teacher: new Set([
      'view_my_groups', 'view_students_limited',
      'manage_homework', 'manage_attendance', 'manage_results',
      'view_homework', 'view_attendance', 'view_results', 'view_profile'
    ]),
    student: new Set([
      'view_homework', 'view_attendance', 'view_results', 'view_profile', 'view_my_group'
    ])
  };

  function can(permission) {
    const user = getCurrentUser();
    if (!user) return false;
    const set = PERMISSIONS[user.role];
    return !!(set && set.has(permission));
  }

  function hasRole(...roles) {
    const user = getCurrentUser();
    return !!(user && roles.includes(user.role));
  }

  function uid(prefix = 'id') {
    return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDate(iso) {
    if (!iso) return '-';
    const d = new Date(iso + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatDateTime(ts) {
    if (!ts) return '-';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function formatDateLong(d = new Date()) {
    return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    if (!name) return 'U';
    const parts = String(name).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function debounce(fn, delay = 250) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function getInitialsColor(name) {
    // Deterministic soft color based on name
    const palette = [
      ['#E6F0EB', '#2F6B4F'],
      ['#EDF3F8', '#4A7FA8'],
      ['#FBF4E6', '#B07A1E'],
      ['#F8EEEE', '#B85C5C'],
      ['#F0F1F6', '#5F6E8C'],
      ['#EEF5F1', '#3E7D62']
    ];
    let hash = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) hash = s.charCodeAt(i) + ((hash << 5) - hash);
    const idx = Math.abs(hash) % palette.length;
    return palette[idx];
  }

  function avatarHTML(name, sizeClass = '', photo = '') {
    const [bg, fg] = getInitialsColor(name);
    const safePhoto = isSafePhoto(photo) ? photo : '';
    const inner = safePhoto
      ? `<img src="${escapeHTML(safePhoto)}" alt="${escapeHTML(name)}">`
      : `<span>${escapeHTML(initials(name))}</span>`;
    return `<div class="avatar ${sizeClass}" style="background:${bg};color:${fg};">${inner}</div>`;
  }

  function isSafePhoto(photo) {
    return typeof photo === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(photo);
  }

  function renderAvatarElement(el, name, photo = '') {
    if (!el) return;
    const [bg, fg] = getInitialsColor(name);
    el.style.background = bg;
    el.style.color = fg;
    el.innerHTML = isSafePhoto(photo)
      ? `<img src="${escapeHTML(photo)}" alt="${escapeHTML(name)}">`
      : `<span>${escapeHTML(initials(name))}</span>`;
  }

  function normalize(str) {
    return String(str || '').toLowerCase().trim();
  }

  function includesQuery(haystack, query) {
    return normalize(haystack).includes(normalize(query));
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function isValidPhone(phone) {
    return /^[+]?[\d\s().-]{7,20}$/.test(String(phone || '').trim());
  }

  function compareISO(a, b) {
    // returns negative if a < b
    return String(a || '').localeCompare(String(b || ''));
  }

  function daysFromNow(iso) {
    const d = new Date(iso + 'T00:00:00');
    const now = new Date(todayISO() + 'T00:00:00');
    return Math.round((d - now) / (1000 * 60 * 60 * 24));
  }

  function gradeBadgeClass(grade) {
    const g = String(grade || '').toUpperCase().trim();
    if (['A', 'A+', 'A-'].includes(g)) return 'badge-green';
    if (['B', 'B+', 'B-'].includes(g)) return 'badge-blue';
    if (['C', 'C+', 'C-'].includes(g)) return 'badge-yellow';
    return 'badge-red';
  }

  function statusBadge(status) {
    const s = normalize(status);
    if (s === 'active') return '<span class="badge badge-green">Active</span>';
    if (s === 'inactive') return '<span class="badge badge-gray">Inactive</span>';
    if (s === 'pending') return '<span class="badge badge-yellow">Pending</span>';
    if (s === 'submitted') return '<span class="badge badge-blue">Submitted</span>';
    if (s === 'checked') return '<span class="badge badge-green">Checked</span>';
    if (s === 'overdue') return '<span class="badge badge-red">Overdue</span>';
    if (s === 'present') return '<span class="badge badge-green">Present</span>';
    if (s === 'absent') return '<span class="badge badge-red">Absent</span>';
    if (s === 'late') return '<span class="badge badge-yellow">Late</span>';
    return `<span class="badge badge-gray">${escapeHTML(status || '-')}</span>`;
  }

  // --------------------------------------------------
  // DATA STORE
  // --------------------------------------------------
  let db = null;

  function getSeedData() {
    return {
      admins: [
        {
          id: 'adm_1',
          name: 'Sarah Mitchell',
          username: 'admin',
          email: 'sarah.mitchell@edumanage.school',
          phone: '+1 (555) 210-1001',
          password: 'Admin@123',
          status: 'active',
          createdAt: '2025-09-01'
        },
        {
          id: 'adm_2',
          name: 'James Carter',
          username: 'admin2',
          email: 'james.carter@edumanage.school',
          phone: '+1 (555) 210-1002',
          password: 'Admin@123',
          status: 'active',
          createdAt: '2025-10-12'
        }
      ],
      teachers: [
        {
          id: 'tch_1',
          name: 'Emily Johnson',
          username: 'teacher1',
          email: 'emily.johnson@edumanage.school',
          phone: '+1 (555) 320-2001',
          subject: 'Mathematics',
          groupIds: ['grp_1', 'grp_2'],
          status: 'active',
          password: 'Teacher@123',
          createdAt: '2025-08-15'
        },
        {
          id: 'tch_2',
          name: 'Daniel Roberts',
          username: 'teacher2',
          email: 'daniel.roberts@edumanage.school',
          phone: '+1 (555) 320-2002',
          subject: 'English Language',
          groupIds: ['grp_1', 'grp_3'],
          status: 'active',
          password: 'Teacher@123',
          createdAt: '2025-08-20'
        },
        {
          id: 'tch_3',
          name: 'Olivia Chen',
          username: 'teacher3',
          email: 'olivia.chen@edumanage.school',
          phone: '+1 (555) 320-2003',
          subject: 'Science',
          groupIds: ['grp_2'],
          status: 'active',
          password: 'Teacher@123',
          createdAt: '2025-09-05'
        }
      ],
      students: [
        {
          id: 'stu_1',
          studentId: 'STU-2025-001',
          name: 'Alex Turner',
          username: 'student1',
          email: 'alex.turner@student.edumanage.school',
          phone: '+1 (555) 430-3001',
          groupId: 'grp_1',
          enrollmentDate: '2025-09-01',
          status: 'active',
          password: 'Student@123'
        },
        {
          id: 'stu_2',
          studentId: 'STU-2025-002',
          name: 'Mia Parker',
          username: 'student2',
          email: 'mia.parker@student.edumanage.school',
          phone: '+1 (555) 430-3002',
          groupId: 'grp_1',
          enrollmentDate: '2025-09-01',
          status: 'active',
          password: 'Student@123'
        },
        {
          id: 'stu_3',
          studentId: 'STU-2025-003',
          name: 'Noah Williams',
          username: 'student3',
          email: 'noah.williams@student.edumanage.school',
          phone: '+1 (555) 430-3003',
          groupId: 'grp_2',
          enrollmentDate: '2025-09-03',
          status: 'active',
          password: 'Student@123'
        },
        {
          id: 'stu_4',
          studentId: 'STU-2025-004',
          name: 'Sophia Martinez',
          username: 'student4',
          email: 'sophia.martinez@student.edumanage.school',
          phone: '+1 (555) 430-3004',
          groupId: 'grp_2',
          enrollmentDate: '2025-09-03',
          status: 'active',
          password: 'Student@123'
        },
        {
          id: 'stu_5',
          studentId: 'STU-2025-005',
          name: 'Liam Brown',
          username: 'student5',
          email: 'liam.brown@student.edumanage.school',
          phone: '+1 (555) 430-3005',
          groupId: 'grp_3',
          enrollmentDate: '2025-09-05',
          status: 'active',
          password: 'Student@123'
        },
        {
          id: 'stu_6',
          studentId: 'STU-2025-006',
          name: 'Emma Davis',
          username: 'student6',
          email: 'emma.davis@student.edumanage.school',
          phone: '+1 (555) 430-3006',
          groupId: 'grp_3',
          enrollmentDate: '2025-09-05',
          status: 'inactive',
          password: 'Student@123'
        }
      ],
      groups: [
        {
          id: 'grp_1',
          name: 'Grade 10-A',
          subject: 'Mathematics & English',
          teacherIds: ['tch_1', 'tch_2'],
          schedule: 'Mon, Wed, Fri - 09:00 AM',
          description: 'Core academic group for grade 10 students.'
        },
        {
          id: 'grp_2',
          name: 'Grade 10-B',
          subject: 'Mathematics & Science',
          teacherIds: ['tch_1', 'tch_3'],
          schedule: 'Tue, Thu - 10:30 AM',
          description: 'Science-focused group for grade 10 students.'
        },
        {
          id: 'grp_3',
          name: 'English Advanced',
          subject: 'English Language',
          teacherIds: ['tch_2'],
          schedule: 'Mon, Thu - 01:00 PM',
          description: 'Advanced English language and literature group.'
        }
      ],
      homework: [
        {
          id: 'hw_1',
          title: 'Algebra Practice Set 5',
          description: 'Complete exercises 1-20 from chapter 5. Show all working steps clearly.',
          groupId: 'grp_1',
          teacherId: 'tch_1',
          dueDate: offsetDate(2),
          createdAt: offsetDate(-3),
          submissions: {
            'stu_1': { status: 'submitted', submittedAt: offsetDate(-1), grade: '', feedback: '' },
            'stu_2': { status: 'pending', submittedAt: '', grade: '', feedback: '' }
          }
        },
        {
          id: 'hw_2',
          title: 'Essay: My Learning Goals',
          description: 'Write a 500-word essay describing your learning goals for this semester.',
          groupId: 'grp_1',
          teacherId: 'tch_2',
          dueDate: offsetDate(5),
          createdAt: offsetDate(-2),
          submissions: {
            'stu_1': { status: 'pending', submittedAt: '', grade: '', feedback: '' },
            'stu_2': { status: 'submitted', submittedAt: offsetDate(0), grade: '', feedback: '' }
          }
        },
        {
          id: 'hw_3',
          title: 'Physics Lab Report',
          description: 'Prepare a lab report on the motion experiment conducted in class.',
          groupId: 'grp_2',
          teacherId: 'tch_3',
          dueDate: offsetDate(-1),
          createdAt: offsetDate(-6),
          submissions: {
            'stu_3': { status: 'checked', submittedAt: offsetDate(-2), grade: 'A-', feedback: 'Excellent analysis and clear presentation.' },
            'stu_4': { status: 'submitted', submittedAt: offsetDate(-1), grade: '', feedback: '' }
          }
        },
        {
          id: 'hw_4',
          title: 'Reading Comprehension Unit 4',
          description: 'Read Unit 4 and answer the comprehension questions at the end of the chapter.',
          groupId: 'grp_3',
          teacherId: 'tch_2',
          dueDate: offsetDate(3),
          createdAt: offsetDate(-1),
          submissions: {
            'stu_5': { status: 'pending', submittedAt: '', grade: '', feedback: '' },
            'stu_6': { status: 'pending', submittedAt: '', grade: '', feedback: '' }
          }
        }
      ],
      attendance: [
        // grp_1 recent
        { id: 'att_1', date: offsetDate(-2), groupId: 'grp_1', studentId: 'stu_1', status: 'present', note: '' },
        { id: 'att_2', date: offsetDate(-2), groupId: 'grp_1', studentId: 'stu_2', status: 'absent', note: 'Sick leave' },
        { id: 'att_3', date: offsetDate(-5), groupId: 'grp_1', studentId: 'stu_1', status: 'present', note: '' },
        { id: 'att_4', date: offsetDate(-5), groupId: 'grp_1', studentId: 'stu_2', status: 'present', note: '' },
        { id: 'att_5', date: offsetDate(-7), groupId: 'grp_1', studentId: 'stu_1', status: 'late', note: 'Arrived 10 min late' },
        { id: 'att_6', date: offsetDate(-7), groupId: 'grp_1', studentId: 'stu_2', status: 'present', note: '' },
        // grp_2
        { id: 'att_7', date: offsetDate(-1), groupId: 'grp_2', studentId: 'stu_3', status: 'present', note: '' },
        { id: 'att_8', date: offsetDate(-1), groupId: 'grp_2', studentId: 'stu_4', status: 'present', note: '' },
        { id: 'att_9', date: offsetDate(-4), groupId: 'grp_2', studentId: 'stu_3', status: 'present', note: '' },
        { id: 'att_10', date: offsetDate(-4), groupId: 'grp_2', studentId: 'stu_4', status: 'absent', note: 'Family appointment' },
        // grp_3
        { id: 'att_11', date: offsetDate(-3), groupId: 'grp_3', studentId: 'stu_5', status: 'present', note: '' },
        { id: 'att_12', date: offsetDate(-3), groupId: 'grp_3', studentId: 'stu_6', status: 'absent', note: '' }
      ],
      results: [
        { id: 'res_1', studentId: 'stu_1', groupId: 'grp_1', subject: 'Mathematics', assessment: 'Midterm Exam', grade: 'A', score: 92, date: offsetDate(-10), teacherId: 'tch_1', feedback: 'Strong understanding of algebraic concepts.' },
        { id: 'res_2', studentId: 'stu_2', groupId: 'grp_1', subject: 'Mathematics', assessment: 'Midterm Exam', grade: 'B+', score: 87, date: offsetDate(-10), teacherId: 'tch_1', feedback: 'Good work. Review geometry problems for improvement.' },
        { id: 'res_3', studentId: 'stu_1', groupId: 'grp_1', subject: 'English Language', assessment: 'Essay Assignment', grade: 'A-', score: 90, date: offsetDate(-7), teacherId: 'tch_2', feedback: 'Well-structured essay with clear arguments.' },
        { id: 'res_4', studentId: 'stu_3', groupId: 'grp_2', subject: 'Science', assessment: 'Lab Report', grade: 'A-', score: 88, date: offsetDate(-6), teacherId: 'tch_3', feedback: 'Excellent analysis and clear presentation.' },
        { id: 'res_5', studentId: 'stu_4', groupId: 'grp_2', subject: 'Mathematics', assessment: 'Quiz 3', grade: 'B', score: 83, date: offsetDate(-5), teacherId: 'tch_1', feedback: 'Solid effort. Practice word problems.' },
        { id: 'res_6', studentId: 'stu_5', groupId: 'grp_3', subject: 'English Language', assessment: 'Reading Test', grade: 'B+', score: 86, date: offsetDate(-4), teacherId: 'tch_2', feedback: 'Good comprehension. Work on vocabulary range.' }
      ],
      notifications: [
        { id: 'n_1', text: 'New homework "Algebra Practice Set 5" was assigned to Grade 10-A.', time: offsetDateTime(-3, 9, 15), read: false, type: 'homework' },
        { id: 'n_2', text: 'Attendance was recorded for Grade 10-B.', time: offsetDateTime(-1, 11, 0), read: false, type: 'attendance' },
        { id: 'n_3', text: 'A new result was added for Alex Turner (Mathematics).', time: offsetDateTime(-2, 14, 30), read: true, type: 'result' }
      ],
      settings: {
        schoolName: 'EduManage Academy'
      }
    };
  }

  function offsetDate(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function offsetDateTime(days, hour = 9, minute = 0) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  }

  function loadDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        db = getSeedData();
        saveDB();
        return;
      }
      const parsed = JSON.parse(raw);
      // Basic shape validation
      if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.teachers) || !Array.isArray(parsed.groups)) {
        db = getSeedData();
        saveDB();
        return;
      }
      db = parsed;
      // Ensure required collections exist (for forward compatibility)
      db.admins = db.admins || [];
      db.teachers = db.teachers || [];
      db.students = db.students || [];
      db.groups = db.groups || [];
      db.homework = db.homework || [];
      db.attendance = db.attendance || [];
      db.results = db.results || [];
      db.notifications = db.notifications || [];
      db.settings = db.settings || { schoolName: 'EduManage Academy' };
    } catch (e) {
      console.error('Failed to load data, resetting.', e);
      db = getSeedData();
      saveDB();
    }
  }

  function saveDB() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  function resetDB() {
    db = getSeedData();
    saveDB();
  }

  // --------------------------------------------------
  // SESSION / AUTH
  // --------------------------------------------------
  let currentSession = null; // { role, id, username }

  function getCurrentUser() {
    if (!currentSession) return null;
    const { role, id } = currentSession;
    if (role === 'superadmin') {
      return {
        id: 'superadmin',
        name: 'Super Administrator',
        username: 'superadmin',
        email: 'superadmin@edumanage.school',
        phone: '+1 (555) 000-0001',
        role: 'superadmin',
        status: 'active',
        photo: db.settings?.superadminPhoto || '',
        createdAt: '2025-01-01'
      };
    }
    if (role === 'admin') return db.admins.find(a => a.id === id) ? { ...db.admins.find(a => a.id === id), role: 'admin' } : null;
    if (role === 'teacher') return db.teachers.find(t => t.id === id) ? { ...db.teachers.find(t => t.id === id), role: 'teacher' } : null;
    if (role === 'student') return db.students.find(s => s.id === id) ? { ...db.students.find(s => s.id === id), role: 'student' } : null;
    return null;
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.role) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    currentSession = null;
  }

  function authenticate(identifier, password) {
    const ident = normalize(identifier);
    const pass = String(password || '');

    // Super Admin (built-in account)
    if ((ident === 'superadmin' || ident === 'superadmin@edumanage.school') && pass === 'Admin@123') {
      return { role: 'superadmin', id: 'superadmin', username: 'superadmin' };
    }

    // Admins
    const admin = db.admins.find(a =>
      a.status === 'active' &&
      (normalize(a.username) === ident || normalize(a.email) === ident)
    );
    if (admin && admin.password === pass) {
      return { role: 'admin', id: admin.id, username: admin.username };
    }

    // Teachers
    const teacher = db.teachers.find(t =>
      t.status === 'active' &&
      (normalize(t.username) === ident || normalize(t.email) === ident)
    );
    if (teacher && teacher.password === pass) {
      return { role: 'teacher', id: teacher.id, username: teacher.username };
    }

    // Students
    const student = db.students.find(s =>
      s.status === 'active' &&
      (normalize(s.username) === ident || normalize(s.email) === ident || normalize(s.studentId) === ident)
    );
    if (student && student.password === pass) {
      return { role: 'student', id: student.id, username: student.username };
    }

    return null;
  }

  function login(identifier, password) {
    const session = authenticate(identifier, password);
    if (!session) return { ok: false, message: 'Invalid username/email or password. Please try again.' };
    currentSession = session;
    saveSession(session);
    return { ok: true };
  }

  function logout() {
    clearSession();
    showLoginView();
    showToast('Signed out', 'You have been signed out successfully.', 'info');
  }

  function requireAuth() {
    if (!currentSession) {
      showLoginView();
      return false;
    }
    const user = getCurrentUser();
    if (!user) {
      clearSession();
      showLoginView();
      return false;
    }
    return true;
  }
  // --------------------------------------------------
  // UI HELPERS: TOASTS, MODALS, CONFIRM
  // --------------------------------------------------
  function showToast(title, message = '', type = 'info', duration = 3200) {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const icons = {
      success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>',
      error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m9 9 6 6M15 9l-6 6"/></svg>',
      warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3 2 20h20L12 3Z"/><path d="M12 9v4"/><path d="M12 16h.01"/></svg>',
      info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/></svg>'
    };
    el.innerHTML = `
      <span class="toast-icon">${icons[type] || icons.info}</span>
      <div class="toast-content">
        <p class="toast-title">${escapeHTML(title)}</p>
        ${message ? `<p class="toast-message">${escapeHTML(message)}</p>` : ''}
      </div>
      <button class="toast-close" aria-label="Dismiss notification">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    `;
    const close = () => {
      if (el.classList.contains('removing')) return;
      el.classList.add('removing');
      el.addEventListener('animationend', () => el.remove(), { once: true });
    };
    el.querySelector('.toast-close').addEventListener('click', close);
    container.appendChild(el);
    if (duration > 0) setTimeout(close, duration);
  }

  let activeModal = null;

  function openModal({ title, subtitle = '', contentHTML = '', footerHTML = '', maxWidth = '' }) {
    const overlay = document.getElementById('modalOverlay');
    const modal = overlay.querySelector('.modal');
    document.getElementById('modalTitle').textContent = title;
    const sub = document.getElementById('modalSubtitle');
    sub.textContent = subtitle;
    sub.style.display = subtitle ? 'block' : 'none';
    document.getElementById('modalBody').innerHTML = contentHTML;
    const footer = document.getElementById('modalFooter');
    footer.innerHTML = footerHTML;
    footer.style.display = footerHTML ? 'flex' : 'none';
    modal.style.maxWidth = maxWidth || '';
    overlay.classList.add('show');
    overlay.setAttribute('aria-hidden', 'false');
    activeModal = overlay;
    document.body.style.overflow = 'hidden';
    // Focus first focusable
    requestAnimationFrame(() => {
      const focusable = overlay.querySelector('button:not(.modal-close), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (focusable) focusable.focus();
    });
  }

  function syncBodyScrollLock() {
    const anyOpen = document.querySelectorAll('.modal-overlay.show').length > 0;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
  }

  function closeModal() {
    const overlay = document.getElementById('modalOverlay');
    overlay.classList.remove('show');
    overlay.setAttribute('aria-hidden', 'true');
    document.getElementById('modalBody').innerHTML = '';
    document.getElementById('modalFooter').innerHTML = '';
    activeModal = null;
    syncBodyScrollLock();
  }

  function confirmDialog({ title = 'Confirm action', message = 'Are you sure?', okText = 'Delete', cancelText = 'Cancel', danger = true }) {
    return new Promise((resolve) => {
      const overlay = document.getElementById('confirmOverlay');
      document.getElementById('confirmTitle').textContent = title;
      document.getElementById('confirmMessage').innerHTML = message;
      const okBtn = document.getElementById('confirmOkBtn');
      const cancelBtn = document.getElementById('confirmCancelBtn');
      okBtn.textContent = okText;
      cancelBtn.textContent = cancelText;
      okBtn.className = 'btn ' + (danger ? 'btn-danger' : 'btn-primary');

      const cleanup = (result) => {
        overlay.classList.remove('show');
        overlay.setAttribute('aria-hidden', 'true');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        overlay.removeEventListener('click', onOverlay);
        document.getElementById('confirmCloseBtn').removeEventListener('click', onCancel);
        document.removeEventListener('keydown', onKey);
        syncBodyScrollLock();
        resolve(result);
      };
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onOverlay = (e) => { if (e.target === overlay) cleanup(false); };
      const onKey = (e) => { if (e.key === 'Escape') cleanup(false); };

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      overlay.addEventListener('click', onOverlay);
      document.getElementById('confirmCloseBtn').addEventListener('click', onCancel);
      document.addEventListener('keydown', onKey);

      overlay.classList.add('show');
      overlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(() => okBtn.focus());
    });
  }

  // --------------------------------------------------
  // NAVIGATION & ACCESS CONTROL
  // --------------------------------------------------
  const PAGE_TITLES = {
    dashboard: 'Dashboard',
    administrators: 'Administrators',
    teachers: 'Teachers',
    students: 'Students',
    groups: 'Groups',
    myGroups: 'My Groups',
    homework: 'Homework',
    attendance: 'Attendance',
    results: 'Academic Results',
    profile: 'My Profile'
  };

  const PAGE_PERMISSIONS = {
    dashboard: 'view_profile', // everyone logged in
    administrators: 'manage_admins',
    teachers: 'view_teachers',
    students: 'view_students',
    groups: 'view_groups',
    myGroups: 'view_my_groups',
    homework: 'view_homework',
    attendance: 'view_attendance',
    results: 'view_results',
    profile: 'view_profile'
  };

  let currentPage = 'dashboard';

  function canAccessPage(page) {
    const perm = PAGE_PERMISSIONS[page];
    if (!perm) return false;
    return can(perm);
  }

  function navigateTo(page, options = {}) {
    if (!requireAuth()) return;
    if (!PAGE_TITLES[page]) page = 'dashboard';
    if (!canAccessPage(page)) {
      showToast('Access denied', 'You do not have permission to view this section.', 'error');
      page = 'dashboard';
    }
    currentPage = page;

    // Update nav active state
    document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.page === page);
    });

    // Show page
    document.querySelectorAll('.page').forEach(sec => {
      sec.classList.toggle('active', sec.id === `page-${page}`);
    });

    // Update title/breadcrumb
    document.getElementById('pageTitle').textContent = PAGE_TITLES[page] || 'Dashboard';
    document.getElementById('pageBreadcrumb').textContent = getRoleLabel(getCurrentUser()?.role) + ' Workspace';

    // Close mobile sidebar
    closeSidebarMobile();

    // Render page content
    renderPage(page, options);

    // Scroll main content to top
    document.querySelector('.main-content').scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function getRoleLabel(role) {
    return ROLE_LABELS[role] || 'User';
  }

  function applyRoleVisibility() {
    const user = getCurrentUser();
    if (!user) return;
    const role = user.role;

    document.querySelectorAll('.nav-item[data-roles]').forEach(item => {
      const allowed = item.dataset.roles.split(',').map(s => s.trim());
      item.style.display = allowed.includes(role) ? '' : 'none';
    });

    // Elements gated by permission attribute
    document.querySelectorAll('[data-permission]').forEach(el => {
      const perm = el.dataset.permission;
      el.style.display = can(perm) ? '' : 'none';
    });

    // Role-specific action visibility (more specific than permission flags)
    const homeworkAdd = document.getElementById('addHomeworkBtn');
    if (homeworkAdd) homeworkAdd.style.display = (role === 'teacher') ? '' : 'none';
    const resultAdd = document.getElementById('addResultBtn');
    if (resultAdd) resultAdd.style.display = (role === 'teacher') ? '' : 'none';
    const addAdmin = document.getElementById('addAdminBtn');
    if (addAdmin) addAdmin.style.display = (role === 'superadmin') ? '' : 'none';

    // Role-specific tweaks
    document.getElementById('homeworkSubtitle').textContent = role === 'student'
      ? 'View your assigned homework and submission status.'
      : role === 'teacher'
        ? 'Create assignments, review submissions, and give feedback.'
        : 'Review homework assignments across groups.';
    document.getElementById('attendanceSubtitle').textContent = role === 'student'
      ? 'View your personal attendance history and summary.'
      : role === 'teacher'
        ? 'Record and review attendance for your groups.'
        : 'Review attendance records across the school.';
    document.getElementById('resultsSubtitle').textContent = role === 'student'
      ? 'View your grades and teacher feedback.'
      : role === 'teacher'
        ? 'Record grades and feedback for your students.'
        : 'Review academic performance across the school.';
  }

  function updateUserChrome() {
    const user = getCurrentUser();
    if (!user) return;
    const name = user.name;
    const roleLabel = getRoleLabel(user.role);

    renderAvatarElement(document.getElementById('sidebarAvatar'), name, user.photo || '');
    document.getElementById('sidebarUserName').textContent = name;
    document.getElementById('sidebarUserRole').textContent = roleLabel;

    renderAvatarElement(document.getElementById('topbarAvatar'), name, user.photo || '');
    document.getElementById('topbarUserName').textContent = name;
    document.getElementById('topbarUserRole').textContent = roleLabel;

    document.getElementById('topbarDate').textContent = formatDateLong(new Date());
  }

  function showAppShell() {
    document.getElementById('loginView').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    applyRoleVisibility();
    updateUserChrome();
    renderNotifications();
    navigateTo('dashboard');
  }

  function showLoginView() {
    document.getElementById('appShell').classList.add('hidden');
    document.getElementById('loginView').classList.remove('hidden');
    document.getElementById('loginForm').reset();
    clearLoginErrors();
    closeSidebarMobile();
    closeModal();
  }

  function openSidebarMobile() {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarOverlay').classList.add('show');
  }
  function closeSidebarMobile() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('show');
  }
  // --------------------------------------------------
  // DATA HELPERS / LOOKUPS
  // --------------------------------------------------
  function getGroupById(id) { return db.groups.find(g => g.id === id) || null; }
  function getTeacherById(id) { return db.teachers.find(t => t.id === id) || null; }
  function getStudentById(id) { return db.students.find(s => s.id === id) || null; }
  function getAdminById(id) { return db.admins.find(a => a.id === id) || null; }

  function getGroupName(id) {
    const g = getGroupById(id);
    return g ? g.name : 'Unassigned';
  }

  function getTeacherName(id) {
    const t = getTeacherById(id);
    return t ? t.name : 'Unassigned';
  }

  function getStudentName(id) {
    const s = getStudentById(id);
    return s ? s.name : 'Unknown student';
  }

  function getStudentsByGroup(groupId) {
    return db.students.filter(s => s.groupId === groupId);
  }

  function getGroupsForTeacher(teacherId) {
    return db.groups.filter(g => (g.teacherIds || []).includes(teacherId));
  }

  function getStudentsForTeacher(teacherId) {
    const groupIds = new Set(getGroupsForTeacher(teacherId).map(g => g.id));
    return db.students.filter(s => groupIds.has(s.groupId));
  }

  function getHomeworkForTeacher(teacherId) {
    return db.homework.filter(h => h.teacherId === teacherId);
  }

  function getHomeworkForStudent(studentId) {
    const student = getStudentById(studentId);
    if (!student) return [];
    return db.homework.filter(h => h.groupId === student.groupId);
  }

  function getAttendanceForStudent(studentId) {
    return db.attendance.filter(a => a.studentId === studentId);
  }

  function getAttendanceForTeacher(teacherId) {
    const groupIds = new Set(getGroupsForTeacher(teacherId).map(g => g.id));
    return db.attendance.filter(a => groupIds.has(a.groupId));
  }

  function getResultsForStudent(studentId) {
    return db.results.filter(r => r.studentId === studentId);
  }

  function getResultsForTeacher(teacherId) {
    return db.results.filter(r => r.teacherId === teacherId);
  }

  function teacherTeachesStudent(teacherId, studentId) {
    return getStudentsForTeacher(teacherId).some(s => s.id === studentId);
  }

  function getVisibleStudents() {
    const user = getCurrentUser();
    if (!user) return [];
    if (user.role === 'superadmin' || user.role === 'admin') return [...db.students];
    if (user.role === 'teacher') return getStudentsForTeacher(user.id);
    if (user.role === 'student') return db.students.filter(s => s.id === user.id);
    return [];
  }

  function getVisibleGroups() {
    const user = getCurrentUser();
    if (!user) return [];
    if (user.role === 'superadmin' || user.role === 'admin') return [...db.groups];
    if (user.role === 'teacher') return getGroupsForTeacher(user.id);
    if (user.role === 'student') {
      const s = getStudentById(user.id);
      return s && s.groupId ? db.groups.filter(g => g.id === s.groupId) : [];
    }
    return [];
  }

  function getVisibleHomework() {
    const user = getCurrentUser();
    if (!user) return [];
    if (user.role === 'superadmin' || user.role === 'admin') return [...db.homework];
    if (user.role === 'teacher') return getHomeworkForTeacher(user.id);
    if (user.role === 'student') return getHomeworkForStudent(user.id);
    return [];
  }

  function getVisibleAttendance() {
    const user = getCurrentUser();
    if (!user) return [];
    if (user.role === 'superadmin' || user.role === 'admin') return [...db.attendance];
    if (user.role === 'teacher') return getAttendanceForTeacher(user.id);
    if (user.role === 'student') return getAttendanceForStudent(user.id);
    return [];
  }

  function getVisibleResults() {
    const user = getCurrentUser();
    if (!user) return [];
    if (user.role === 'superadmin' || user.role === 'admin') return [...db.results];
    if (user.role === 'teacher') return getResultsForTeacher(user.id);
    if (user.role === 'student') return getResultsForStudent(user.id);
    return [];
  }

  function computeStudentAttendanceStats(studentId) {
    const records = getAttendanceForStudent(studentId);
    const total = records.length;
    const present = records.filter(r => r.status === 'present' || r.status === 'late').length;
    const absent = records.filter(r => r.status === 'absent').length;
    const late = records.filter(r => r.status === 'late').length;
    const percent = total === 0 ? 0 : Math.round((present / total) * 100);
    return { total, present, absent, late, percent };
  }

  function computeAverageScore(studentId) {
    const res = getResultsForStudent(studentId);
    if (res.length === 0) return null;
    const sum = res.reduce((acc, r) => acc + (Number(r.score) || 0), 0);
    return Math.round(sum / res.length);
  }

  function getHomeworkStatusForStudent(hw, studentId) {
    const sub = (hw.submissions || {})[studentId];
    const status = sub ? sub.status : 'pending';
    // Derive overdue if pending and past due
    if (status === 'pending' && compareISO(hw.dueDate, todayISO()) < 0) return 'overdue';
    return status;
  }

  function getHomeworkAggregateStatus(hw) {
    const subs = hw.submissions || {};
    const entries = Object.values(subs);
    if (entries.length === 0) return 'pending';
    const allChecked = entries.every(s => s.status === 'checked');
    if (allChecked) return 'checked';
    const anySubmitted = entries.some(s => s.status === 'submitted' || s.status === 'checked');
    if (compareISO(hw.dueDate, todayISO()) < 0 && !anySubmitted) return 'overdue';
    if (anySubmitted) return 'submitted';
    if (compareISO(hw.dueDate, todayISO()) < 0) return 'overdue';
    return 'pending';
  }

  function nextStudentId() {
    const year = new Date().getFullYear();
    let max = 0;
    db.students.forEach(s => {
      const m = String(s.studentId || '').match(/(\d+)$/);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return `STU-${year}-${String(max + 1).padStart(3, '0')}`;
  }

  // --------------------------------------------------
  // RENDER DISPATCH
  // --------------------------------------------------
  function renderPage(page, options = {}) {
    switch (page) {
      case 'dashboard': renderDashboard(); break;
      case 'administrators': renderAdministrators(); break;
      case 'teachers': renderTeachers(); break;
      case 'students': renderStudents(); break;
      case 'groups': renderGroups(); break;
      case 'myGroups': renderMyGroups(); break;
      case 'homework': renderHomework(); break;
      case 'attendance': renderAttendance(); break;
      case 'results': renderResults(); break;
      case 'profile': renderProfile(); break;
      default: renderDashboard();
    }
    // If a global search triggered navigation, apply filter after render
    if (options.search) {
      applyGlobalSearchToPage(page, options.search);
    }
  }

  function applyGlobalSearchToPage(page, query) {
    const map = {
      students: 'studentSearchInput',
      teachers: 'teacherSearchInput',
      groups: 'groupSearchInput',
      administrators: 'adminSearchInput',
      homework: 'homeworkSearchInput',
      results: 'resultsSearchInput'
    };
    const inputId = map[page];
    if (inputId) {
      const input = document.getElementById(inputId);
      if (input) {
        input.value = query;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
  // --------------------------------------------------
  // NOTIFICATIONS
  // --------------------------------------------------
  function renderNotifications() {
    const list = document.getElementById('notificationList');
    const dot = document.getElementById('notificationDot');
    const items = [...(db.notifications || [])].sort((a, b) => String(b.time).localeCompare(String(a.time))).slice(0, 8);
    const unread = items.filter(n => !n.read).length;
    dot.classList.toggle('show', unread > 0);

    if (items.length === 0) {
      list.innerHTML = '<li class="notification-empty">No notifications yet.</li>';
      return;
    }
    list.innerHTML = items.map(n => `
      <li class="notification-item ${n.read ? '' : 'unread'}">
        <span class="notification-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>
        </span>
        <div class="notification-content">
          <p class="notification-text">${escapeHTML(n.text)}</p>
          <p class="notification-time">${escapeHTML(formatDateTime(n.time))}</p>
        </div>
      </li>
    `).join('');
  }

  function addNotification(text, type = 'info') {
    db.notifications.unshift({
      id: uid('n'),
      text,
      time: new Date().toISOString(),
      read: false,
      type
    });
    db.notifications = db.notifications.slice(0, 30);
    saveDB();
    renderNotifications();
  }

  function markAllNotificationsRead() {
    db.notifications.forEach(n => n.read = true);
    saveDB();
    renderNotifications();
  }

  // --------------------------------------------------
  // DASHBOARD
  // --------------------------------------------------
  function renderDashboard() {
    const user = getCurrentUser();
    if (!user) return;

    const greetingName = user.name.split(' ')[0] || user.name;
    document.getElementById('dashboardGreeting').textContent = `Welcome back, ${greetingName}`;
    document.getElementById('dashboardRolePill').textContent = getRoleLabel(user.role);

    const role = user.role;
    let stats = [];
    let mainTitle = 'Overview';
    let mainSubtitle = 'Recent records.';
    let mainHead = '';
    let mainRows = '';
    let secondaryTitle = 'Quick summary';
    let secondarySubtitle = 'A snapshot of important information.';
    let secondaryHTML = '';
    let scheduleHTML = '';

    if (role === 'superadmin' || role === 'admin') {
      const totalStudents = db.students.length;
      const totalTeachers = db.teachers.length;
      const totalGroups = db.groups.length;
      const pendingHw = db.homework.filter(h => getHomeworkAggregateStatus(h) === 'pending' || getHomeworkAggregateStatus(h) === 'overdue').length;
      stats = [
        { label: 'Total students', value: totalStudents, note: `${db.students.filter(s=>s.status==='active').length} active`, icon: 'green', iconSvg: iconUsers() },
        { label: 'Total teachers', value: totalTeachers, note: `${db.teachers.filter(t=>t.status==='active').length} active`, icon: 'blue', iconSvg: iconTeacher() },
        { label: 'Groups', value: totalGroups, note: 'Active learning groups', icon: 'amber', iconSvg: iconGroup() },
        { label: 'Homework pending', value: pendingHw, note: 'Needs attention', icon: 'rose', iconSvg: iconHomework() }
      ];
      if (role === 'superadmin') {
        // show admins count as extra note in subtitle
        document.getElementById('dashboardSubtitle').textContent = `You have ${db.admins.length} administrator(s) and ${totalStudents} students in the system.`;
      } else {
        document.getElementById('dashboardSubtitle').textContent = `Here is an overview of your school activity today.`;
      }

      mainTitle = 'Recent students';
      mainSubtitle = 'Latest enrolled students in the system.';
      mainHead = '<tr><th>Student</th><th>Group</th><th>Enrolled</th><th>Status</th></tr>';
      const recentStudents = [...db.students].sort((a,b) => String(b.enrollmentDate).localeCompare(String(a.enrollmentDate))).slice(0, 5);
      mainRows = recentStudents.map(s => `
        <tr>
          <td>
            <div class="user-cell">
              ${avatarHTML(s.name, '', s.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name">${escapeHTML(s.name)}</p>
                <p class="user-cell-sub">${escapeHTML(s.email)}</p>
              </div>
            </div>
          </td>
          <td>${escapeHTML(getGroupName(s.groupId))}</td>
          <td class="cell-muted">${escapeHTML(formatDate(s.enrollmentDate))}</td>
          <td>${statusBadge(s.status)}</td>
        </tr>
      `).join('') || '<tr class="table-empty-row"><td colspan="4">No students yet.</td></tr>';

      secondaryTitle = 'Groups overview';
      secondarySubtitle = 'Student distribution by group.';
      secondaryHTML = db.groups.map(g => {
        const count = getStudentsByGroup(g.id).length;
        return `
          <div class="summary-item">
            <div>
              <p class="summary-label">${escapeHTML(g.name)}</p>
              <p style="font-size:12px;color:var(--text-light);margin-top:3px;">${escapeHTML(g.subject || '')}</p>
            </div>
            <span class="summary-value">${count} student${count === 1 ? '' : 's'}</span>
          </div>
        `;
      }).join('') || '<p class="cell-muted">No groups created yet.</p>';

      scheduleHTML = buildScheduleForGroups(db.groups.slice(0, 4));
    }

    else if (role === 'teacher') {
      const myGroups = getGroupsForTeacher(user.id);
      const myStudents = getStudentsForTeacher(user.id);
      const myHomework = getHomeworkForTeacher(user.id);
      const toCheck = myHomework.filter(h => {
        return Object.values(h.submissions || {}).some(s => s.status === 'submitted');
      }).length;
      stats = [
        { label: 'My groups', value: myGroups.length, note: 'Assigned to you', icon: 'green', iconSvg: iconGroup() },
        { label: 'My students', value: myStudents.length, note: 'Across your groups', icon: 'blue', iconSvg: iconUsers() },
        { label: 'Assignments', value: myHomework.length, note: `${toCheck} need review`, icon: 'amber', iconSvg: iconHomework() },
        { label: 'To review', value: toCheck, note: 'Submitted homework', icon: 'rose', iconSvg: iconCheck() }
      ];
      document.getElementById('dashboardSubtitle').textContent = `You have ${myStudents.length} student(s) across ${myGroups.length} group(s).`;

      mainTitle = 'My students';
      mainSubtitle = 'Students in your assigned groups.';
      mainHead = '<tr><th>Student</th><th>Group</th><th>Attendance</th><th>Avg. score</th></tr>';
      mainRows = myStudents.slice(0, 6).map(s => {
        const att = computeStudentAttendanceStats(s.id);
        const avg = computeAverageScore(s.id);
        return `
          <tr>
            <td>
              <div class="user-cell">
                ${avatarHTML(s.name, '', s.photo || '')}
                <div class="user-cell-meta">
                  <p class="user-cell-name">${escapeHTML(s.name)}</p>
                  <p class="user-cell-sub">${escapeHTML(s.studentId || '')}</p>
                </div>
              </div>
            </td>
            <td>${escapeHTML(getGroupName(s.groupId))}</td>
            <td>${att.total ? `${att.percent}%` : '<span class="cell-muted">No records</span>'}</td>
            <td>${avg !== null ? `${avg}%` : '<span class="cell-muted">No results</span>'}</td>
          </tr>
        `;
      }).join('') || '<tr class="table-empty-row"><td colspan="4">No students assigned to your groups yet.</td></tr>';

      secondaryTitle = 'Homework to review';
      secondarySubtitle = 'Assignments that need your attention.';
      const reviewItems = myHomework
        .map(h => ({ ...h, agg: getHomeworkAggregateStatus(h) }))
        .filter(h => h.agg === 'submitted' || h.agg === 'pending' || h.agg === 'overdue')
        .sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)))
        .slice(0, 5);
      secondaryHTML = reviewItems.map(h => `
        <div class="summary-item">
          <div>
            <p class="summary-label" style="color:var(--text);font-weight:500;">${escapeHTML(h.title)}</p>
            <p style="font-size:12px;color:var(--text-light);margin-top:3px;">${escapeHTML(getGroupName(h.groupId))} · Due ${escapeHTML(formatDate(h.dueDate))}</p>
          </div>
          ${statusBadge(h.agg)}
        </div>
      `).join('') || '<p class="cell-muted">No homework to review right now.</p>';

      scheduleHTML = buildScheduleForGroups(myGroups);
    }

    else if (role === 'student') {
      const myHomework = getHomeworkForStudent(user.id);
      const pending = myHomework.filter(h => {
        const st = getHomeworkStatusForStudent(h, user.id);
        return st === 'pending' || st === 'overdue';
      }).length;
      const att = computeStudentAttendanceStats(user.id);
      const avg = computeAverageScore(user.id);
      const myResults = getResultsForStudent(user.id);
      stats = [
        { label: 'My attendance', value: att.total ? `${att.percent}%` : 'N/A', note: `${att.present}/${att.total} sessions present`, icon: 'green', iconSvg: iconCalendar() },
        { label: 'Pending homework', value: pending, note: `${myHomework.length} total assignments`, icon: 'amber', iconSvg: iconHomework() },
        { label: 'Average score', value: avg !== null ? `${avg}%` : 'N/A', note: `${myResults.length} graded result(s)`, icon: 'blue', iconSvg: iconChart() },
        { label: 'My group', value: getGroupName(getStudentById(user.id)?.groupId), note: 'Current enrollment', icon: 'rose', iconSvg: iconGroup(), isText: true }
      ];
      document.getElementById('dashboardSubtitle').textContent = `Here's a summary of your learning progress.`;

      mainTitle = 'My homework';
      mainSubtitle = 'Your recent assignments and their status.';
      mainHead = '<tr><th>Assignment</th><th>Due date</th><th>Status</th><th>Grade</th></tr>';
      const sortedHw = [...myHomework].sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)));
      mainRows = sortedHw.slice(0, 6).map(h => {
        const st = getHomeworkStatusForStudent(h, user.id);
        const sub = (h.submissions || {})[user.id] || {};
        return `
          <tr>
            <td>
              <div class="user-cell-meta">
                <p class="user-cell-name">${escapeHTML(h.title)}</p>
                <p class="user-cell-sub">${escapeHTML(getTeacherName(h.teacherId))}</p>
              </div>
            </td>
            <td class="cell-muted">${escapeHTML(formatDate(h.dueDate))}</td>
            <td>${statusBadge(st)}</td>
            <td>${sub.grade ? `<span class="badge ${gradeBadgeClass(sub.grade)}">${escapeHTML(sub.grade)}</span>` : '<span class="cell-muted">-</span>'}</td>
          </tr>
        `;
      }).join('') || '<tr class="table-empty-row"><td colspan="4">No homework assigned yet.</td></tr>';

      secondaryTitle = 'Recent results';
      secondarySubtitle = 'Your latest grades and feedback.';
      secondaryHTML = myResults.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,5).map(r => `
        <div class="summary-item">
          <div>
            <p class="summary-label" style="color:var(--text);font-weight:500;">${escapeHTML(r.assessment)}</p>
            <p style="font-size:12px;color:var(--text-light);margin-top:3px;">${escapeHTML(r.subject)} · ${escapeHTML(formatDate(r.date))}</p>
          </div>
          <span class="badge ${gradeBadgeClass(r.grade)}">${escapeHTML(r.grade)}</span>
        </div>
      `).join('') || '<p class="cell-muted">No results yet.</p>';

      const myGroup = getGroupById(getStudentById(user.id)?.groupId);
      scheduleHTML = myGroup ? buildScheduleForGroups([myGroup]) : '<li class="summary-item"><span class="summary-label">No group assigned yet.</span></li>';
    }

    // Render stats
    document.getElementById('dashboardStats').innerHTML = stats.map(s => `
      <div class="stat-card">
        <div class="stat-icon ${s.icon}">${s.iconSvg}</div>
        <div class="stat-meta">
          <p class="stat-label">${escapeHTML(s.label)}</p>
          <p class="stat-value" ${s.isText ? 'style="font-size:20px;line-height:1.3;"' : ''}>${escapeHTML(String(s.value))}</p>
          <p class="stat-note">${escapeHTML(s.note || '')}</p>
        </div>
      </div>
    `).join('');

    document.getElementById('dashboardMainTableTitle').textContent = mainTitle;
    document.getElementById('dashboardMainTableSubtitle').textContent = mainSubtitle;
    document.getElementById('dashboardMainTableHead').innerHTML = mainHead;
    document.getElementById('dashboardMainTableBody').innerHTML = mainRows;
    document.getElementById('dashboardMainTableEmpty').classList.toggle('hidden', !!mainRows);

    document.getElementById('dashboardSecondaryTitle').textContent = secondaryTitle;
    document.getElementById('dashboardSecondarySubtitle').textContent = secondarySubtitle;
    document.getElementById('dashboardSecondaryContent').innerHTML = secondaryHTML;
    document.getElementById('dashboardScheduleList').innerHTML = scheduleHTML;

    renderDashboardActivity();
  }

  function buildScheduleForGroups(groups) {
    if (!groups || groups.length === 0) {
      return '<li class="summary-item"><span class="summary-label">No schedule to show.</span></li>';
    }
    return groups.map(g => `
      <li class="schedule-item">
        <div class="schedule-time">${escapeHTML((g.schedule || 'TBA').split(' - ')[1] || 'TBA')}</div>
        <div class="schedule-body">
          <p class="schedule-title">${escapeHTML(g.name)}</p>
          <p class="schedule-meta">${escapeHTML(g.schedule || 'Schedule not set')} · ${escapeHTML(g.subject || '')}</p>
        </div>
      </li>
    `).join('');
  }

  function renderDashboardActivity() {
    const list = document.getElementById('dashboardActivityList');
    const items = buildActivityItems().slice(0, 6);
    if (items.length === 0) {
      list.innerHTML = '<li class="activity-item"><div class="activity-content"><p class="activity-text">No recent activity yet.</p></div></li>';
      return;
    }
    list.innerHTML = items.map(item => `
      <li class="activity-item">
        <span class="activity-dot ${item.color || 'green'}"></span>
        <div class="activity-content">
          <p class="activity-text">${item.text}</p>
          <p class="activity-meta">${escapeHTML(item.meta)}</p>
        </div>
      </li>
    `).join('');
  }

  function buildActivityItems() {
    const items = [];
    // Recent homework
    db.homework.slice().sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,3).forEach(h => {
      items.push({
        color: 'amber',
        text: `<strong>Homework assigned:</strong> ${escapeHTML(h.title)} (${escapeHTML(getGroupName(h.groupId))})`,
        meta: `Due ${formatDate(h.dueDate)}`,
        sort: h.createdAt || h.dueDate
      });
    });
    // Recent results
    db.results.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,3).forEach(r => {
      items.push({
        color: 'blue',
        text: `<strong>Result posted:</strong> ${escapeHTML(getStudentName(r.studentId))} received ${escapeHTML(r.grade)} in ${escapeHTML(r.subject)}`,
        meta: formatDate(r.date),
        sort: r.date
      });
    });
    // Recent attendance
    const attByDate = {};
    db.attendance.forEach(a => { attByDate[a.date + '|' + a.groupId] = a; });
    Object.values(attByDate).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,2).forEach(a => {
      items.push({
        color: 'green',
        text: `<strong>Attendance recorded:</strong> ${escapeHTML(getGroupName(a.groupId))}`,
        meta: formatDate(a.date),
        sort: a.date
      });
    });
    // Recent students
    db.students.slice().sort((a,b)=>String(b.enrollmentDate).localeCompare(String(a.enrollmentDate))).slice(0,2).forEach(s => {
      items.push({
        color: 'green',
        text: `<strong>New student enrolled:</strong> ${escapeHTML(s.name)}`,
        meta: formatDate(s.enrollmentDate),
        sort: s.enrollmentDate
      });
    });
    return items.sort((a,b) => String(b.sort).localeCompare(String(a.sort)));
  }

  // --------------------------------------------------
  // ICONS (inline SVG snippets)
  // --------------------------------------------------
  function iconUsers() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'; }
  function iconTeacher() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'; }
  function iconGroup() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M17 20h5v-2a3 3 0 0 0-5.356-1.857"/><path d="M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 0 1 5.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 0 1 9.288 0M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"/></svg>'; }
  function iconHomework() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>'; }
  function iconCalendar() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-5"/></svg>'; }
  function iconChart() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'; }
  function iconCheck() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>'; }
  // --------------------------------------------------
  // ADMINISTRATORS (Super Admin only)
  // --------------------------------------------------
  function renderAdministrators() {
    if (!can('manage_admins')) { navigateTo('dashboard'); return; }
    const q = normalize(document.getElementById('adminSearchInput')?.value || '');
    const tbody = document.getElementById('adminsTableBody');
    const empty = document.getElementById('adminsEmpty');
    const items = db.admins.filter(a => {
      if (!q) return true;
      return [a.name, a.username, a.email, a.phone, a.status].some(v => includesQuery(v, q));
    });
    tbody.innerHTML = items.map(a => `
      <tr>
        <td>
          <div class="user-cell">
            ${avatarHTML(a.name, '', a.photo || '')}
            <div class="user-cell-meta">
              <p class="user-cell-name">${escapeHTML(a.name)}</p>
              <p class="user-cell-sub">${escapeHTML(a.email)}</p>
            </div>
          </div>
        </td>
        <td class="cell-muted">${escapeHTML(a.username)}</td>
        <td class="cell-muted">${escapeHTML(a.phone || '-')}</td>
        <td>${statusBadge(a.status)}</td>
        <td>
          <div class="table-actions">
            <button class="action-btn" data-action="edit-admin" data-id="${escapeHTML(a.id)}" title="Edit" aria-label="Edit administrator">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
            </button>
            <button class="action-btn danger" data-action="delete-admin" data-id="${escapeHTML(a.id)}" title="Delete" aria-label="Delete administrator">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
            </button>
          </div>
        </td>
      </tr>
    `).join('');
    empty.classList.toggle('hidden', items.length > 0);
    tbody.querySelectorAll('[data-action="edit-admin"]').forEach(btn => btn.addEventListener('click', () => openAdminModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-admin"]').forEach(btn => btn.addEventListener('click', () => deleteAdmin(btn.dataset.id)));
  }

  function openAdminModal(adminId = null) {
    if (!can('manage_admins')) return showToast('Access denied', 'Only Super Admin can manage administrators.', 'error');
    const admin = adminId ? getAdminById(adminId) : null;
    const isEdit = !!admin;
    openModal({
      title: isEdit ? 'Edit administrator' : 'Add administrator',
      subtitle: isEdit ? 'Update administrator account details.' : 'Create a new administrator account.',
      contentHTML: `
        <form id="adminForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="adminName">Full name *</label>
              <input type="text" class="input" id="adminName" value="${escapeHTML(admin?.name || '')}" required>
              <p class="field-error" id="err-adminName"></p>
            </div>
            <div class="field">
              <label for="adminUsername">Username *</label>
              <input type="text" class="input" id="adminUsername" value="${escapeHTML(admin?.username || '')}" required>
              <p class="field-error" id="err-adminUsername"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="adminEmail">Email address *</label>
              <input type="email" class="input" id="adminEmail" value="${escapeHTML(admin?.email || '')}" required>
              <p class="field-error" id="err-adminEmail"></p>
            </div>
            <div class="field">
              <label for="adminPhone">Phone number *</label>
              <input type="tel" class="input" id="adminPhone" value="${escapeHTML(admin?.phone || '')}" required>
              <p class="field-error" id="err-adminPhone"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="adminStatus">Status *</label>
              <select class="input" id="adminStatus">
                <option value="active" ${admin?.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="inactive" ${admin?.status === 'inactive' ? 'selected' : ''}>Inactive</option>
              </select>
            </div>
            <div class="field">
              <label for="adminPassword">${isEdit ? 'New password (leave blank to keep)' : 'Password *'}</label>
              <input type="password" class="input" id="adminPassword" value="" placeholder="${isEdit ? 'Leave blank to keep current' : 'Minimum 6 characters'}">
              <p class="field-error" id="err-adminPassword"></p>
            </div>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="adminCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="adminSaveBtn">${isEdit ? 'Save changes' : 'Create administrator'}</button>
      `
    });

    document.getElementById('adminCancelBtn').addEventListener('click', closeModal);
    document.getElementById('adminSaveBtn').addEventListener('click', () => saveAdmin(adminId));
  }

  function saveAdmin(adminId) {
    if (!can('manage_admins')) return showToast('Access denied', 'Only Super Admin can manage administrators.', 'error');
    const isEdit = !!adminId;
    const name = document.getElementById('adminName').value.trim();
    const username = document.getElementById('adminUsername').value.trim();
    const email = document.getElementById('adminEmail').value.trim();
    const phone = document.getElementById('adminPhone').value.trim();
    const status = document.getElementById('adminStatus').value;
    const password = document.getElementById('adminPassword').value;

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    ['err-adminName','err-adminUsername','err-adminEmail','err-adminPhone','err-adminPassword'].forEach(id => setErr(id, ''));
    if (name.length < 2) setErr('err-adminName', 'Please enter a full name.');
    if (username.length < 3) setErr('err-adminUsername', 'Username must be at least 3 characters.');
    else if (!/^[a-zA-Z0-9._-]+$/.test(username)) setErr('err-adminUsername', 'Username can contain letters, numbers, dots, underscores, and hyphens.');
    else if (isUsernameTaken(username, 'admin', adminId)) setErr('err-adminUsername', 'This username is already in use.');
    if (!isValidEmail(email)) setErr('err-adminEmail', 'Enter a valid email address.');
    else if (isEmailTaken(email, 'admin', adminId)) setErr('err-adminEmail', 'This email is already in use.');
    if (!isValidPhone(phone)) setErr('err-adminPhone', 'Enter a valid phone number.');
    if (!isEdit && password.length < 6) setErr('err-adminPassword', 'Password must be at least 6 characters.');
    if (isEdit && password && password.length < 6) setErr('err-adminPassword', 'New password must be at least 6 characters.');
    if (!ok) return;

    if (isEdit) {
      const idx = db.admins.findIndex(a => a.id === adminId);
      if (idx === -1) return showToast('Error', 'Administrator not found.', 'error');
      const prev = db.admins[idx];
      db.admins[idx] = { ...prev, name, username, email, phone, status, password: password ? password : prev.password };
      addNotification(`Administrator "${name}" was updated.`, 'info');
      showToast('Administrator updated', 'Changes have been saved.', 'success');
    } else {
      db.admins.push({ id: uid('adm'), name, username, email, phone, status, password, createdAt: todayISO() });
      addNotification(`New administrator "${name}" was created.`, 'info');
      showToast('Administrator created', 'The new administrator account is ready.', 'success');
    }
    saveDB();
    closeModal();
    renderAdministrators();
    if (currentPage === 'dashboard') renderDashboard();
  }

  async function deleteAdmin(adminId) {
    if (!can('manage_admins')) return showToast('Access denied', 'Only Super Admin can manage administrators.', 'error');
    const admin = getAdminById(adminId);
    if (!admin) return;
    const ok = await confirmDialog({
      title: 'Delete administrator',
      message: `Are you sure you want to delete <strong>${escapeHTML(admin.name)}</strong>? This action cannot be undone.`,
      okText: 'Delete administrator',
      danger: true
    });
    if (!ok) return;
    db.admins = db.admins.filter(a => a.id !== adminId);
    saveDB();
    addNotification(`Administrator "${admin.name}" was deleted.`, 'warning');
    showToast('Administrator deleted', 'The account has been removed.', 'success');
    renderAdministrators();
  }

  function isUsernameTaken(username, role, excludeId = null) {
    const u = normalize(username);
    // Check across all roles including built-in superadmin
    if (u === 'superadmin') return !(role === 'superadmin' && excludeId === 'superadmin');
    const inAdmins = db.admins.some(a => normalize(a.username) === u && a.id !== excludeId);
    const inTeachers = db.teachers.some(t => normalize(t.username) === u && t.id !== excludeId);
    const inStudents = db.students.some(s => normalize(s.username) === u && s.id !== excludeId);
    return inAdmins || inTeachers || inStudents;
  }

  function isEmailTaken(email, role, excludeId = null) {
    const e = normalize(email);
    if (e === 'superadmin@edumanage.school') return true;
    const inAdmins = db.admins.some(a => normalize(a.email) === e && a.id !== excludeId);
    const inTeachers = db.teachers.some(t => normalize(t.email) === e && t.id !== excludeId);
    const inStudents = db.students.some(s => normalize(s.email) === e && s.id !== excludeId);
    return inAdmins || inTeachers || inStudents;
  }
  // --------------------------------------------------
  // TEACHERS
  // --------------------------------------------------
  function renderTeachers() {
    if (!can('view_teachers')) { navigateTo('dashboard'); return; }
    const q = normalize(document.getElementById('teacherSearchInput')?.value || '');
    const subjectFilter = document.getElementById('teacherSubjectFilter')?.value || '';
    const tbody = document.getElementById('teachersTableBody');
    const empty = document.getElementById('teachersEmpty');

    // Populate subject filter
    const subjectSelect = document.getElementById('teacherSubjectFilter');
    if (subjectSelect) {
      const current = subjectSelect.value;
      const subjects = [...new Set(db.teachers.map(t => t.subject).filter(Boolean))].sort();
      subjectSelect.innerHTML = '<option value="">All subjects</option>' + subjects.map(s => `<option value="${escapeHTML(s)}">${escapeHTML(s)}</option>`).join('');
      subjectSelect.value = subjects.includes(current) ? current : '';
    }
    const activeSubject = document.getElementById('teacherSubjectFilter')?.value || '';

    const items = db.teachers.filter(t => {
      if (activeSubject && t.subject !== activeSubject) return false;
      if (!q) return true;
      const groupNames = (t.groupIds || []).map(getGroupName).join(' ');
      return [t.name, t.email, t.phone, t.subject, t.username, t.status, groupNames].some(v => includesQuery(v, q));
    });

    tbody.innerHTML = items.map(t => {
      const groups = (t.groupIds || []).map(getGroupName);
      const groupLabel = groups.length ? groups.map(g => `<span class="tag">${escapeHTML(g)}</span>`).join('') : '<span class="cell-muted">None</span>';
      const actions = can('manage_teachers') ? `
        <div class="table-actions">
          <button class="action-btn" data-action="edit-teacher" data-id="${escapeHTML(t.id)}" title="Edit" aria-label="Edit teacher">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="action-btn danger" data-action="delete-teacher" data-id="${escapeHTML(t.id)}" title="Delete" aria-label="Delete teacher">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      ` : '<span class="cell-muted">-</span>';
      return `
        <tr>
          <td>
            <div class="user-cell">
              ${avatarHTML(t.name, '', t.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name">${escapeHTML(t.name)}</p>
                <p class="user-cell-sub">${escapeHTML(t.email)}</p>
              </div>
            </div>
          </td>
          <td>${escapeHTML(t.subject || '-')}</td>
          <td class="cell-muted">${escapeHTML(t.phone || '-')}</td>
          <td><div class="tag-list">${groupLabel}</div></td>
          <td>${statusBadge(t.status)}</td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');
    empty.classList.toggle('hidden', items.length > 0);

    tbody.querySelectorAll('[data-action="edit-teacher"]').forEach(btn => btn.addEventListener('click', () => openTeacherModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-teacher"]').forEach(btn => btn.addEventListener('click', () => deleteTeacher(btn.dataset.id)));
  }

  function openTeacherModal(teacherId = null) {
    if (!can('manage_teachers')) return showToast('Access denied', 'You do not have permission to manage teachers.', 'error');
    const t = teacherId ? getTeacherById(teacherId) : null;
    const isEdit = !!t;
    const groupOptions = db.groups.map(g => {
      const selected = t?.groupIds?.includes(g.id) ? 'selected' : '';
      return `<option value="${escapeHTML(g.id)}" ${selected}>${escapeHTML(g.name)}</option>`;
    }).join('');

    openModal({
      title: isEdit ? 'Edit teacher' : 'Add teacher',
      subtitle: isEdit ? 'Update teacher profile and assignments.' : 'Create a new teacher profile.',
      contentHTML: `
        <form id="teacherForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="teacherName">Full name *</label>
              <input type="text" class="input" id="teacherName" value="${escapeHTML(t?.name || '')}" required>
              <p class="field-error" id="err-teacherName"></p>
            </div>
            <div class="field">
              <label for="teacherUsername">Username *</label>
              <input type="text" class="input" id="teacherUsername" value="${escapeHTML(t?.username || '')}" required>
              <p class="field-error" id="err-teacherUsername"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="teacherEmail">Email address *</label>
              <input type="email" class="input" id="teacherEmail" value="${escapeHTML(t?.email || '')}" required>
              <p class="field-error" id="err-teacherEmail"></p>
            </div>
            <div class="field">
              <label for="teacherPhone">Phone number *</label>
              <input type="tel" class="input" id="teacherPhone" value="${escapeHTML(t?.phone || '')}" required>
              <p class="field-error" id="err-teacherPhone"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="teacherSubject">Subject / specialization *</label>
              <input type="text" class="input" id="teacherSubject" value="${escapeHTML(t?.subject || '')}" placeholder="e.g. Mathematics" required>
              <p class="field-error" id="err-teacherSubject"></p>
            </div>
            <div class="field">
              <label for="teacherStatus">Employment status *</label>
              <select class="input" id="teacherStatus">
                <option value="active" ${t?.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="inactive" ${t?.status === 'inactive' ? 'selected' : ''}>Inactive</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="teacherGroups">Assigned groups</label>
              <select class="input" id="teacherGroups" multiple size="4" style="min-height: 110px; padding: 8px 10px;">
                ${groupOptions || '<option value="" disabled>No groups available</option>'}
              </select>
              <p class="field-hint">Hold Ctrl (Windows) to select multiple groups.</p>
            </div>
            <div class="field">
              <label for="teacherPassword">${isEdit ? 'New password (leave blank to keep)' : 'Password *'}</label>
              <input type="password" class="input" id="teacherPassword" value="" placeholder="${isEdit ? 'Leave blank to keep current' : 'Minimum 6 characters'}">
              <p class="field-error" id="err-teacherPassword"></p>
            </div>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="teacherCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="teacherSaveBtn">${isEdit ? 'Save changes' : 'Create teacher'}</button>
      `,
      maxWidth: '720px'
    });

    document.getElementById('teacherCancelBtn').addEventListener('click', closeModal);
    document.getElementById('teacherSaveBtn').addEventListener('click', () => saveTeacher(teacherId));
  }

  function getSelectedValues(selectEl) {
    return Array.from(selectEl.selectedOptions).map(o => o.value).filter(Boolean);
  }

  function saveTeacher(teacherId) {
    if (!can('manage_teachers')) return showToast('Access denied', 'You do not have permission to manage teachers.', 'error');
    const isEdit = !!teacherId;
    const name = document.getElementById('teacherName').value.trim();
    const username = document.getElementById('teacherUsername').value.trim();
    const email = document.getElementById('teacherEmail').value.trim();
    const phone = document.getElementById('teacherPhone').value.trim();
    const subject = document.getElementById('teacherSubject').value.trim();
    const status = document.getElementById('teacherStatus').value;
    const password = document.getElementById('teacherPassword').value;
    const groupIds = getSelectedValues(document.getElementById('teacherGroups'));

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    ['err-teacherName','err-teacherUsername','err-teacherEmail','err-teacherPhone','err-teacherSubject','err-teacherPassword'].forEach(id => setErr(id, ''));
    if (name.length < 2) setErr('err-teacherName', 'Please enter a full name.');
    if (username.length < 3) setErr('err-teacherUsername', 'Username must be at least 3 characters.');
    else if (!/^[a-zA-Z0-9._-]+$/.test(username)) setErr('err-teacherUsername', 'Username can contain letters, numbers, dots, underscores, and hyphens.');
    else if (isUsernameTaken(username, 'teacher', teacherId)) setErr('err-teacherUsername', 'This username is already in use.');
    if (!isValidEmail(email)) setErr('err-teacherEmail', 'Enter a valid email address.');
    else if (isEmailTaken(email, 'teacher', teacherId)) setErr('err-teacherEmail', 'This email is already in use.');
    if (!isValidPhone(phone)) setErr('err-teacherPhone', 'Enter a valid phone number.');
    if (subject.length < 2) setErr('err-teacherSubject', 'Please enter a subject or specialization.');
    if (!isEdit && password.length < 6) setErr('err-teacherPassword', 'Password must be at least 6 characters.');
    if (isEdit && password && password.length < 6) setErr('err-teacherPassword', 'New password must be at least 6 characters.');
    if (!ok) return;

    if (isEdit) {
      const idx = db.teachers.findIndex(x => x.id === teacherId);
      if (idx === -1) return showToast('Error', 'Teacher not found.', 'error');
      const prev = db.teachers[idx];
      db.teachers[idx] = { ...prev, name, username, email, phone, subject, status, groupIds, password: password ? password : prev.password };
      syncGroupTeacherAssignments(teacherId, groupIds);
      addNotification(`Teacher "${name}" was updated.`, 'info');
      showToast('Teacher updated', 'Changes have been saved.', 'success');
    } else {
      const newId = uid('tch');
      db.teachers.push({ id: newId, name, username, email, phone, subject, status, groupIds, password, createdAt: todayISO() });
      syncGroupTeacherAssignments(newId, groupIds);
      addNotification(`New teacher "${name}" was added.`, 'info');
      showToast('Teacher created', 'The teacher profile has been created.', 'success');
    }
    saveDB();
    closeModal();
    renderTeachers();
    if (currentPage === 'dashboard') renderDashboard();
  }

  function syncGroupTeacherAssignments(teacherId, groupIds) {
    // Ensure group.teacherIds reflects the teacher's selected groups
    db.groups.forEach(g => {
      const has = (g.teacherIds || []).includes(teacherId);
      const shouldHave = groupIds.includes(g.id);
      if (shouldHave && !has) {
        g.teacherIds = [...(g.teacherIds || []), teacherId];
      } else if (!shouldHave && has) {
        g.teacherIds = (g.teacherIds || []).filter(id => id !== teacherId);
      }
    });
  }

  async function deleteTeacher(teacherId) {
    if (!can('manage_teachers')) return showToast('Access denied', 'You do not have permission to manage teachers.', 'error');
    const t = getTeacherById(teacherId);
    if (!t) return;
    const ok = await confirmDialog({
      title: 'Delete teacher',
      message: `Are you sure you want to delete <strong>${escapeHTML(t.name)}</strong>? Their group assignments will be removed.`,
      okText: 'Delete teacher',
      danger: true
    });
    if (!ok) return;
    db.teachers = db.teachers.filter(x => x.id !== teacherId);
    db.groups.forEach(g => { g.teacherIds = (g.teacherIds || []).filter(id => id !== teacherId); });
    // Keep homework/results but they will show "Unassigned" if teacher missing (safe)
    saveDB();
    addNotification(`Teacher "${t.name}" was deleted.`, 'warning');
    showToast('Teacher deleted', 'The teacher profile has been removed.', 'success');
    renderTeachers();
    if (currentPage === 'dashboard') renderDashboard();
  }
  // --------------------------------------------------
  // STUDENTS
  // --------------------------------------------------
  function renderStudents() {
    if (!can('view_students')) { navigateTo('dashboard'); return; }
    const q = normalize(document.getElementById('studentSearchInput')?.value || '');
    const groupFilter = document.getElementById('studentGroupFilter')?.value || '';
    const statusFilter = document.getElementById('studentStatusFilter')?.value || '';
    const tbody = document.getElementById('studentsTableBody');
    const empty = document.getElementById('studentsEmpty');

    // Populate group filter
    const groupSelect = document.getElementById('studentGroupFilter');
    if (groupSelect) {
      const current = groupSelect.value;
      groupSelect.innerHTML = '<option value="">All groups</option>' +
        db.groups.map(g => `<option value="${escapeHTML(g.id)}">${escapeHTML(g.name)}</option>`).join('');
      groupSelect.value = db.groups.some(g => g.id === current) ? current : '';
    }
    const activeGroup = document.getElementById('studentGroupFilter')?.value || '';

    const items = db.students.filter(s => {
      if (activeGroup && s.groupId !== activeGroup) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (!q) return true;
      return [s.name, s.studentId, s.email, s.phone, s.username, getGroupName(s.groupId), s.status].some(v => includesQuery(v, q));
    });

    tbody.innerHTML = items.map(s => {
      const actions = can('manage_students') ? `
        <div class="table-actions">
          <button class="action-btn" data-action="view-student" data-id="${escapeHTML(s.id)}" title="View" aria-label="View student">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
          <button class="action-btn" data-action="edit-student" data-id="${escapeHTML(s.id)}" title="Edit" aria-label="Edit student">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="action-btn danger" data-action="delete-student" data-id="${escapeHTML(s.id)}" title="Delete" aria-label="Delete student">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      ` : `
        <div class="table-actions">
          <button class="action-btn" data-action="view-student" data-id="${escapeHTML(s.id)}" title="View" aria-label="View student">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
        </div>
      `;
      return `
        <tr>
          <td>
            <div class="user-cell">
              ${avatarHTML(s.name, '', s.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name">${escapeHTML(s.name)}</p>
                <p class="user-cell-sub">${escapeHTML(s.email)}</p>
              </div>
            </div>
          </td>
          <td class="cell-muted">${escapeHTML(s.studentId || '-')}</td>
          <td>${escapeHTML(getGroupName(s.groupId))}</td>
          <td class="cell-muted">${escapeHTML(s.phone || '-')}</td>
          <td class="cell-muted">${escapeHTML(formatDate(s.enrollmentDate))}</td>
          <td>${statusBadge(s.status)}</td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');
    empty.classList.toggle('hidden', items.length > 0);

    tbody.querySelectorAll('[data-action="view-student"]').forEach(btn => btn.addEventListener('click', () => openStudentDetailModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="edit-student"]').forEach(btn => btn.addEventListener('click', () => openStudentModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-student"]').forEach(btn => btn.addEventListener('click', () => deleteStudent(btn.dataset.id)));
  }

  function openStudentDetailModal(studentId) {
    const s = getStudentById(studentId);
    if (!s) return;
    // Permission check: admin/superadmin can view any; teacher only their students; student only self
    const user = getCurrentUser();
    if (user.role === 'teacher' && !teacherTeachesStudent(user.id, studentId)) {
      return showToast('Access denied', 'You can only view students in your groups.', 'error');
    }
    if (user.role === 'student' && user.id !== studentId) {
      return showToast('Access denied', 'You can only view your own profile.', 'error');
    }
    const att = computeStudentAttendanceStats(studentId);
    const avg = computeAverageScore(studentId);
    const results = getResultsForStudent(studentId).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0, 4);
    openModal({
      title: s.name,
      subtitle: `${s.studentId} · ${getGroupName(s.groupId)}`,
      contentHTML: `
        <div class="detail-list" style="margin-bottom: 20px;">
          <div class="detail-row"><span class="label">Email</span><span class="value">${escapeHTML(s.email)}</span></div>
          <div class="detail-row"><span class="label">Phone</span><span class="value">${escapeHTML(s.phone || '-')}</span></div>
          <div class="detail-row"><span class="label">Enrollment date</span><span class="value">${escapeHTML(formatDate(s.enrollmentDate))}</span></div>
          <div class="detail-row"><span class="label">Status</span><span class="value">${statusBadge(s.status)}</span></div>
          <div class="detail-row"><span class="label">Attendance</span><span class="value">${att.total ? `${att.percent}% (${att.present}/${att.total})` : 'No records'}</span></div>
          <div class="detail-row"><span class="label">Average score</span><span class="value">${avg !== null ? `${avg}%` : 'No results'}</span></div>
        </div>
        <div>
          <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px;">Recent results</p>
          ${results.length ? `
            <div class="summary-list">
              ${results.map(r => `
                <div class="summary-item">
                  <div>
                    <p class="summary-label" style="color:var(--text);font-weight:500;">${escapeHTML(r.assessment)}</p>
                    <p style="font-size:12px;color:var(--text-light);margin-top:3px;">${escapeHTML(r.subject)} · ${escapeHTML(formatDate(r.date))}</p>
                  </div>
                  <span class="badge ${gradeBadgeClass(r.grade)}">${escapeHTML(r.grade)}</span>
                </div>
              `).join('')}
            </div>
          ` : '<p class="cell-muted" style="font-size:13px;">No results recorded yet.</p>'}
        </div>
      `,
      footerHTML: `<button class="btn btn-secondary" id="studentDetailCloseBtn">Close</button>`,
      maxWidth: '620px'
    });
    document.getElementById('studentDetailCloseBtn').addEventListener('click', closeModal);
  }

  function openStudentModal(studentId = null) {
    if (!can('manage_students')) return showToast('Access denied', 'You do not have permission to manage students.', 'error');
    const s = studentId ? getStudentById(studentId) : null;
    const isEdit = !!s;
    const groupOptions = db.groups.map(g => `<option value="${escapeHTML(g.id)}" ${s?.groupId === g.id ? 'selected' : ''}>${escapeHTML(g.name)}</option>`).join('');

    openModal({
      title: isEdit ? 'Edit student' : 'Add student',
      subtitle: isEdit ? 'Update student profile and enrollment details.' : 'Create a new student profile.',
      contentHTML: `
        <form id="studentForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="studentName">Full name *</label>
              <input type="text" class="input" id="studentName" value="${escapeHTML(s?.name || '')}" required>
              <p class="field-error" id="err-studentName"></p>
            </div>
            <div class="field">
              <label for="studentStudentId">Student ID *</label>
              <input type="text" class="input" id="studentStudentId" value="${escapeHTML(s?.studentId || nextStudentId())}" required>
              <p class="field-error" id="err-studentStudentId"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="studentUsername">Username *</label>
              <input type="text" class="input" id="studentUsername" value="${escapeHTML(s?.username || '')}" required>
              <p class="field-error" id="err-studentUsername"></p>
            </div>
            <div class="field">
              <label for="studentEmail">Email address *</label>
              <input type="email" class="input" id="studentEmail" value="${escapeHTML(s?.email || '')}" required>
              <p class="field-error" id="err-studentEmail"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="studentPhone">Phone number *</label>
              <input type="tel" class="input" id="studentPhone" value="${escapeHTML(s?.phone || '')}" required>
              <p class="field-error" id="err-studentPhone"></p>
            </div>
            <div class="field">
              <label for="studentGroup">Assigned group</label>
              <select class="input" id="studentGroup">
                <option value="">Unassigned</option>
                ${groupOptions}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="studentEnrollmentDate">Enrollment date *</label>
              <input type="date" class="input" id="studentEnrollmentDate" value="${escapeHTML(s?.enrollmentDate || todayISO())}" required>
              <p class="field-error" id="err-studentEnrollmentDate"></p>
            </div>
            <div class="field">
              <label for="studentStatus">Status *</label>
              <select class="input" id="studentStatus">
                <option value="active" ${s?.status === 'active' ? 'selected' : ''}>Active</option>
                <option value="inactive" ${s?.status === 'inactive' ? 'selected' : ''}>Inactive</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="studentPassword">${isEdit ? 'New password (leave blank to keep)' : 'Password *'}</label>
              <input type="password" class="input" id="studentPassword" value="" placeholder="${isEdit ? 'Leave blank to keep current' : 'Minimum 6 characters'}">
              <p class="field-error" id="err-studentPassword"></p>
            </div>
            <div class="field"></div>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="studentCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="studentSaveBtn">${isEdit ? 'Save changes' : 'Create student'}</button>
      `,
      maxWidth: '760px'
    });

    document.getElementById('studentCancelBtn').addEventListener('click', closeModal);
    document.getElementById('studentSaveBtn').addEventListener('click', () => saveStudent(studentId));
  }

  function saveStudent(studentId) {
    if (!can('manage_students')) return showToast('Access denied', 'You do not have permission to manage students.', 'error');
    const isEdit = !!studentId;
    const name = document.getElementById('studentName').value.trim();
    const studentCode = document.getElementById('studentStudentId').value.trim();
    const username = document.getElementById('studentUsername').value.trim();
    const email = document.getElementById('studentEmail').value.trim();
    const phone = document.getElementById('studentPhone').value.trim();
    const groupId = document.getElementById('studentGroup').value;
    const enrollmentDate = document.getElementById('studentEnrollmentDate').value;
    const status = document.getElementById('studentStatus').value;
    const password = document.getElementById('studentPassword').value;

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    ['err-studentName','err-studentStudentId','err-studentUsername','err-studentEmail','err-studentPhone','err-studentEnrollmentDate','err-studentPassword'].forEach(id => setErr(id, ''));
    if (name.length < 2) setErr('err-studentName', 'Please enter a full name.');
    if (studentCode.length < 3) setErr('err-studentStudentId', 'Student ID is required.');
    else if (db.students.some(x => normalize(x.studentId) === normalize(studentCode) && x.id !== studentId)) setErr('err-studentStudentId', 'This Student ID is already in use.');
    if (username.length < 3) setErr('err-studentUsername', 'Username must be at least 3 characters.');
    else if (!/^[a-zA-Z0-9._-]+$/.test(username)) setErr('err-studentUsername', 'Username can contain letters, numbers, dots, underscores, and hyphens.');
    else if (isUsernameTaken(username, 'student', studentId)) setErr('err-studentUsername', 'This username is already in use.');
    if (!isValidEmail(email)) setErr('err-studentEmail', 'Enter a valid email address.');
    else if (isEmailTaken(email, 'student', studentId)) setErr('err-studentEmail', 'This email is already in use.');
    if (!isValidPhone(phone)) setErr('err-studentPhone', 'Enter a valid phone number.');
    if (!enrollmentDate) setErr('err-studentEnrollmentDate', 'Enrollment date is required.');
    if (!isEdit && password.length < 6) setErr('err-studentPassword', 'Password must be at least 6 characters.');
    if (isEdit && password && password.length < 6) setErr('err-studentPassword', 'New password must be at least 6 characters.');
    if (groupId && !getGroupById(groupId)) { showToast('Error', 'Selected group does not exist.', 'error'); return; }
    if (!ok) return;

    if (isEdit) {
      const idx = db.students.findIndex(x => x.id === studentId);
      if (idx === -1) return showToast('Error', 'Student not found.', 'error');
      const prev = db.students[idx];
      const oldGroupId = prev.groupId;
      db.students[idx] = { ...prev, name, studentId: studentCode, username, email, phone, groupId, enrollmentDate, status, password: password ? password : prev.password };
      // If group changed, clean up homework submissions for old group homework that don't apply? Keep them harmless.
      // Ensure new group homework has no stale required entries (we handle missing entries as pending).
      addNotification(`Student "${name}" was updated.`, 'info');
      showToast('Student updated', 'Changes have been saved.', 'success');
    } else {
      db.students.push({ id: uid('stu'), studentId: studentCode, name, username, email, phone, groupId, enrollmentDate, status, password });
      addNotification(`New student "${name}" was added.`, 'info');
      showToast('Student created', 'The student profile has been created.', 'success');
    }
    saveDB();
    closeModal();
    renderStudents();
    if (currentPage === 'dashboard') renderDashboard();
  }

  async function deleteStudent(studentId) {
    if (!can('manage_students')) return showToast('Access denied', 'You do not have permission to manage students.', 'error');
    const s = getStudentById(studentId);
    if (!s) return;
    const ok = await confirmDialog({
      title: 'Delete student',
      message: `Are you sure you want to delete <strong>${escapeHTML(s.name)}</strong>? Their attendance and results records will also be removed.`,
      okText: 'Delete student',
      danger: true
    });
    if (!ok) return;
    db.students = db.students.filter(x => x.id !== studentId);
    db.attendance = db.attendance.filter(a => a.studentId !== studentId);
    db.results = db.results.filter(r => r.studentId !== studentId);
    db.homework.forEach(h => { if (h.submissions && h.submissions[studentId]) { delete h.submissions[studentId]; } });
    saveDB();
    addNotification(`Student "${s.name}" was deleted.`, 'warning');
    showToast('Student deleted', 'The student and related records were removed.', 'success');
    renderStudents();
    if (currentPage === 'dashboard') renderDashboard();
  }
  // --------------------------------------------------
  // GROUPS
  // --------------------------------------------------
  function renderGroups() {
    if (!can('view_groups')) { navigateTo('dashboard'); return; }
    const q = normalize(document.getElementById('groupSearchInput')?.value || '');
    const tbody = document.getElementById('groupsTableBody');
    const empty = document.getElementById('groupsEmpty');

    const items = db.groups.filter(g => {
      if (!q) return true;
      const teacherNames = (g.teacherIds || []).map(getTeacherName).join(' ');
      return [g.name, g.subject, g.schedule, teacherNames].some(v => includesQuery(v, q));
    });

    tbody.innerHTML = items.map(g => {
      const teachers = (g.teacherIds || []).map(getTeacherName);
      const teacherLabel = teachers.length ? escapeHTML(teachers.join(', ')) : '<span class="cell-muted">Unassigned</span>';
      const count = getStudentsByGroup(g.id).length;
      const actions = can('manage_groups') ? `
        <div class="table-actions">
          <button class="action-btn" data-action="view-group" data-id="${escapeHTML(g.id)}" title="View" aria-label="View group">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
          <button class="action-btn" data-action="edit-group" data-id="${escapeHTML(g.id)}" title="Edit" aria-label="Edit group">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="action-btn danger" data-action="delete-group" data-id="${escapeHTML(g.id)}" title="Delete" aria-label="Delete group">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      ` : `
        <div class="table-actions">
          <button class="action-btn" data-action="view-group" data-id="${escapeHTML(g.id)}" title="View" aria-label="View group">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
        </div>
      `;
      return `
        <tr>
          <td>
            <div class="user-cell-meta">
              <p class="user-cell-name">${escapeHTML(g.name)}</p>
              <p class="user-cell-sub">${escapeHTML(g.description || 'No description')}</p>
            </div>
          </td>
          <td>${escapeHTML(g.subject || '-')}</td>
          <td>${teacherLabel}</td>
          <td><span class="badge badge-neutral">${count} student${count === 1 ? '' : 's'}</span></td>
          <td class="cell-muted">${escapeHTML(g.schedule || '-')}</td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');
    empty.classList.toggle('hidden', items.length > 0);

    tbody.querySelectorAll('[data-action="view-group"]').forEach(btn => btn.addEventListener('click', () => openGroupDetailModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="edit-group"]').forEach(btn => btn.addEventListener('click', () => openGroupModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-group"]').forEach(btn => btn.addEventListener('click', () => deleteGroup(btn.dataset.id)));
  }

  function openGroupDetailModal(groupId) {
    const g = getGroupById(groupId);
    if (!g) return;
    // Access: admin/superadmin ok; teacher only if assigned; student only if their group
    const user = getCurrentUser();
    if (user.role === 'teacher' && !(g.teacherIds || []).includes(user.id)) {
      return showToast('Access denied', 'You can only view your assigned groups.', 'error');
    }
    if (user.role === 'student') {
      const s = getStudentById(user.id);
      if (!s || s.groupId !== groupId) return showToast('Access denied', 'You can only view your own group.', 'error');
    }
    const students = getStudentsByGroup(groupId);
    const teachers = (g.teacherIds || []).map(getTeacherById).filter(Boolean);
    openModal({
      title: g.name,
      subtitle: g.subject || 'Group details',
      contentHTML: `
        <div class="detail-list" style="margin-bottom: 20px;">
          <div class="detail-row"><span class="label">Schedule</span><span class="value">${escapeHTML(g.schedule || '-')}</span></div>
          <div class="detail-row"><span class="label">Teachers</span><span class="value">${teachers.length ? escapeHTML(teachers.map(t=>t.name).join(', ')) : 'Unassigned'}</span></div>
          <div class="detail-row"><span class="label">Students</span><span class="value">${students.length}</span></div>
          <div class="detail-row"><span class="label">Description</span><span class="value">${escapeHTML(g.description || '-')}</span></div>
        </div>
        <div>
          <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px;">Students in this group</p>
          ${students.length ? `
            <div class="table-wrap" style="border:1px solid var(--border-light);border-radius:8px;">
              <table class="table" style="min-width:0;">
                <thead><tr><th>Student</th><th>ID</th><th>Status</th></tr></thead>
                <tbody>
                  ${students.map(s => `
                    <tr>
                      <td>
                        <div class="user-cell">
                          ${avatarHTML(s.name, 'avatar-sm', s.photo || '')}
                          <div class="user-cell-meta">
                            <p class="user-cell-name" style="font-size:13px;">${escapeHTML(s.name)}</p>
                          </div>
                        </div>
                      </td>
                      <td class="cell-muted">${escapeHTML(s.studentId)}</td>
                      <td>${statusBadge(s.status)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : '<p class="cell-muted" style="font-size:13px;">No students assigned to this group.</p>'}
        </div>
      `,
      footerHTML: `<button class="btn btn-secondary" id="groupDetailCloseBtn">Close</button>`,
      maxWidth: '720px'
    });
    document.getElementById('groupDetailCloseBtn').addEventListener('click', closeModal);
  }

  function openGroupModal(groupId = null) {
    if (!can('manage_groups')) return showToast('Access denied', 'You do not have permission to manage groups.', 'error');
    const g = groupId ? getGroupById(groupId) : null;
    const isEdit = !!g;
    const teacherOptions = db.teachers.map(t => `<option value="${escapeHTML(t.id)}" ${(g?.teacherIds || []).includes(t.id) ? 'selected' : ''}>${escapeHTML(t.name)} (${escapeHTML(t.subject)})</option>`).join('');
    // Students: show all students, preselect those in this group
    const studentOptions = db.students.map(s => `<option value="${escapeHTML(s.id)}" ${s.groupId === g?.id ? 'selected' : ''}>${escapeHTML(s.name)} (${escapeHTML(s.studentId)})</option>`).join('');

    openModal({
      title: isEdit ? 'Edit group' : 'Create group',
      subtitle: isEdit ? 'Update group details and assignments.' : 'Create a new learning group.',
      contentHTML: `
        <form id="groupForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="groupName">Group name *</label>
              <input type="text" class="input" id="groupName" value="${escapeHTML(g?.name || '')}" placeholder="e.g. Grade 10-A" required>
              <p class="field-error" id="err-groupName"></p>
            </div>
            <div class="field">
              <label for="groupSubject">Subject / focus</label>
              <input type="text" class="input" id="groupSubject" value="${escapeHTML(g?.subject || '')}" placeholder="e.g. Mathematics">
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="groupSchedule">Schedule</label>
              <input type="text" class="input" id="groupSchedule" value="${escapeHTML(g?.schedule || '')}" placeholder="e.g. Mon, Wed - 09:00 AM">
            </div>
            <div class="field">
              <label for="groupDescription">Description</label>
              <input type="text" class="input" id="groupDescription" value="${escapeHTML(g?.description || '')}" placeholder="Short description">
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="groupTeachers">Assign teachers</label>
              <select class="input" id="groupTeachers" multiple size="4" style="min-height:110px;padding:8px 10px;">
                ${teacherOptions || '<option value="" disabled>No teachers available</option>'}
              </select>
              <p class="field-hint">Hold Ctrl (Windows) to select multiple teachers.</p>
            </div>
            <div class="field">
              <label for="groupStudents">Assign students</label>
              <select class="input" id="groupStudents" multiple size="4" style="min-height:110px;padding:8px 10px;">
                ${studentOptions || '<option value="" disabled>No students available</option>'}
              </select>
              <p class="field-hint">Students selected here will be moved into this group.</p>
            </div>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="groupCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="groupSaveBtn">${isEdit ? 'Save changes' : 'Create group'}</button>
      `,
      maxWidth: '760px'
    });
    document.getElementById('groupCancelBtn').addEventListener('click', closeModal);
    document.getElementById('groupSaveBtn').addEventListener('click', () => saveGroup(groupId));
  }

  function saveGroup(groupId) {
    if (!can('manage_groups')) return showToast('Access denied', 'You do not have permission to manage groups.', 'error');
    const isEdit = !!groupId;
    const name = document.getElementById('groupName').value.trim();
    const subject = document.getElementById('groupSubject').value.trim();
    const schedule = document.getElementById('groupSchedule').value.trim();
    const description = document.getElementById('groupDescription').value.trim();
    const teacherIds = getSelectedValues(document.getElementById('groupTeachers'));
    const studentIds = getSelectedValues(document.getElementById('groupStudents'));

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    setErr('err-groupName', '');
    if (name.length < 2) setErr('err-groupName', 'Group name is required.');
    else if (db.groups.some(g => normalize(g.name) === normalize(name) && g.id !== groupId)) setErr('err-groupName', 'A group with this name already exists.');
    if (!ok) return;

    if (isEdit) {
      const idx = db.groups.findIndex(g => g.id === groupId);
      if (idx === -1) return showToast('Error', 'Group not found.', 'error');
      const prev = db.groups[idx];
      db.groups[idx] = { ...prev, name, subject, schedule, description, teacherIds };
      // Sync teacher.groupIds
      db.teachers.forEach(t => {
        const should = teacherIds.includes(t.id);
        const has = (t.groupIds || []).includes(groupId);
        if (should && !has) t.groupIds = [...(t.groupIds || []), groupId];
        if (!should && has) t.groupIds = (t.groupIds || []).filter(id => id !== groupId);
      });
      // Sync students: selected students move into this group; students previously in this group but now unselected become unassigned
      db.students.forEach(s => {
        if (studentIds.includes(s.id)) s.groupId = groupId;
        else if (s.groupId === groupId) s.groupId = '';
      });
      addNotification(`Group "${name}" was updated.`, 'info');
      showToast('Group updated', 'Changes have been saved.', 'success');
    } else {
      const newId = uid('grp');
      db.groups.push({ id: newId, name, subject, schedule, description, teacherIds });
      db.teachers.forEach(t => {
        if (teacherIds.includes(t.id) && !(t.groupIds || []).includes(newId)) {
          t.groupIds = [...(t.groupIds || []), newId];
        }
      });
      db.students.forEach(s => { if (studentIds.includes(s.id)) s.groupId = newId; });
      addNotification(`Group "${name}" was created.`, 'info');
      showToast('Group created', 'The new group is ready.', 'success');
    }
    saveDB();
    closeModal();
    renderGroups();
    if (currentPage === 'dashboard') renderDashboard();
  }

  async function deleteGroup(groupId) {
    if (!can('manage_groups')) return showToast('Access denied', 'You do not have permission to manage groups.', 'error');
    const g = getGroupById(groupId);
    if (!g) return;
    const ok = await confirmDialog({
      title: 'Delete group',
      message: `Are you sure you want to delete <strong>${escapeHTML(g.name)}</strong>? Students in this group will become unassigned.`,
      okText: 'Delete group',
      danger: true
    });
    if (!ok) return;
    db.groups = db.groups.filter(x => x.id !== groupId);
    db.students.forEach(s => { if (s.groupId === groupId) s.groupId = ''; });
    db.teachers.forEach(t => { t.groupIds = (t.groupIds || []).filter(id => id !== groupId); });
    // Keep homework/attendance/results records (they still reference groupId historically) but they remain.
    saveDB();
    addNotification(`Group "${g.name}" was deleted.`, 'warning');
    showToast('Group deleted', 'The group has been removed.', 'success');
    renderGroups();
    if (currentPage === 'dashboard') renderDashboard();
  }

  // --------------------------------------------------
  // MY GROUPS (Teacher view)
  // --------------------------------------------------
  function renderMyGroups() {
    const user = getCurrentUser();
    if (!user || user.role !== 'teacher') { navigateTo('dashboard'); return; }
    const container = document.getElementById('myGroupsContainer');
    const groups = getGroupsForTeacher(user.id);
    if (groups.length === 0) {
      container.innerHTML = `
        <div class="card">
          <div class="card-body">
            <div class="empty-state">
              <p class="empty-title">No groups assigned</p>
              <p>You don't have any groups assigned to you yet. Please contact an administrator.</p>
            </div>
          </div>
        </div>`;
      return;
    }
    container.innerHTML = groups.map(g => {
      const students = getStudentsByGroup(g.id);
      return `
        <div class="card" style="margin-bottom:20px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">${escapeHTML(g.name)}</h3>
              <p class="card-subtitle">${escapeHTML(g.subject || '')} ${g.schedule ? '· ' + escapeHTML(g.schedule) : ''}</p>
            </div>
            <div class="card-header-actions">
              <span class="badge badge-neutral">${students.length} student${students.length === 1 ? '' : 's'}</span>
            </div>
          </div>
          <div class="card-body card-body-flush">
            <div class="table-wrap">
              <table class="table" style="min-width:520px;">
                <thead><tr><th>Student</th><th>Student ID</th><th>Attendance</th><th>Average score</th><th>Action</th></tr></thead>
                <tbody>
                  ${students.length ? students.map(s => {
                    const att = computeStudentAttendanceStats(s.id);
                    const avg = computeAverageScore(s.id);
                    return `
                      <tr>
                        <td>
                          <div class="user-cell">
                            ${avatarHTML(s.name, '', s.photo || '')}
                            <div class="user-cell-meta">
                              <p class="user-cell-name">${escapeHTML(s.name)}</p>
                              <p class="user-cell-sub">${escapeHTML(s.email)}</p>
                            </div>
                          </div>
                        </td>
                        <td class="cell-muted">${escapeHTML(s.studentId)}</td>
                        <td>${att.total ? `${att.percent}%` : '<span class="cell-muted">No records</span>'}</td>
                        <td>${avg !== null ? `${avg}%` : '<span class="cell-muted">No results</span>'}</td>
                        <td>
                          <button class="action-btn" data-action="view-student" data-id="${escapeHTML(s.id)}" title="View student" aria-label="View student">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
                          </button>
                        </td>
                      </tr>
                    `;
                  }).join('') : '<tr class="table-empty-row"><td colspan="5">No students in this group yet.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-action="view-student"]').forEach(btn => btn.addEventListener('click', () => openStudentDetailModal(btn.dataset.id)));
  }
  // --------------------------------------------------
  // HOMEWORK
  // --------------------------------------------------
  function renderHomework() {
    const user = getCurrentUser();
    if (!user || !can('view_homework')) { navigateTo('dashboard'); return; }

    const q = normalize(document.getElementById('homeworkSearchInput')?.value || '');
    const groupFilter = document.getElementById('homeworkGroupFilter')?.value || '';
    const statusFilter = document.getElementById('homeworkStatusFilter')?.value || '';

    // Populate group filter based on visible groups
    const groupSelect = document.getElementById('homeworkGroupFilter');
    const visibleGroups = getVisibleGroups();
    if (groupSelect) {
      const current = groupSelect.value;
      groupSelect.innerHTML = '<option value="">All groups</option>' +
        visibleGroups.map(g => `<option value="${escapeHTML(g.id)}">${escapeHTML(g.name)}</option>`).join('');
      groupSelect.value = visibleGroups.some(g => g.id === current) ? current : '';
    }
    const activeGroup = document.getElementById('homeworkGroupFilter')?.value || '';

    const tbody = document.getElementById('homeworkTableBody');
    const thead = document.getElementById('homeworkTableHead');
    const empty = document.getElementById('homeworkEmpty');

    if (user.role === 'student') {
      thead.innerHTML = '<tr><th>Assignment</th><th>Group</th><th>Due date</th><th>Status</th><th>Grade</th><th>Action</th></tr>';
      const items = getVisibleHomework().filter(h => {
        if (activeGroup && h.groupId !== activeGroup) return false;
        const st = getHomeworkStatusForStudent(h, user.id);
        if (statusFilter && st !== statusFilter) return false;
        if (!q) return true;
        return [h.title, h.description, getGroupName(h.groupId), getTeacherName(h.teacherId)].some(v => includesQuery(v, q));
      }).sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)));

      tbody.innerHTML = items.map(h => {
        const st = getHomeworkStatusForStudent(h, user.id);
        const sub = (h.submissions || {})[user.id] || {};
        const canSubmit = st === 'pending' || st === 'overdue';
        return `
          <tr>
            <td>
              <div class="user-cell-meta">
                <p class="user-cell-name">${escapeHTML(h.title)}</p>
                <p class="user-cell-sub">${escapeHTML(h.description || '')}</p>
              </div>
            </td>
            <td>${escapeHTML(getGroupName(h.groupId))}</td>
            <td class="cell-muted">${escapeHTML(formatDate(h.dueDate))}</td>
            <td>${statusBadge(st)}</td>
            <td>${sub.grade ? `<span class="badge ${gradeBadgeClass(sub.grade)}">${escapeHTML(sub.grade)}</span>` : '<span class="cell-muted">-</span>'}</td>
            <td>
              <div class="table-actions">
                <button class="action-btn" data-action="view-homework" data-id="${escapeHTML(h.id)}" title="View details" aria-label="View homework">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
                </button>
                ${canSubmit ? `<button class="btn btn-sm btn-secondary" data-action="submit-homework" data-id="${escapeHTML(h.id)}">Mark submitted</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
      empty.classList.toggle('hidden', items.length > 0);
      tbody.querySelectorAll('[data-action="view-homework"]').forEach(btn => btn.addEventListener('click', () => openHomeworkDetailModal(btn.dataset.id)));
      tbody.querySelectorAll('[data-action="submit-homework"]').forEach(btn => btn.addEventListener('click', () => markHomeworkSubmitted(btn.dataset.id)));
      return;
    }

    // Teacher/admin/superadmin view
    thead.innerHTML = '<tr><th>Assignment</th><th>Group</th><th>Teacher</th><th>Due date</th><th>Status</th><th>Submissions</th><th class="col-actions">Actions</th></tr>';
    const items = getVisibleHomework().filter(h => {
      if (activeGroup && h.groupId !== activeGroup) return false;
      const st = getHomeworkAggregateStatus(h);
      if (statusFilter && st !== statusFilter) return false;
      if (!q) return true;
      return [h.title, h.description, getGroupName(h.groupId), getTeacherName(h.teacherId)].some(v => includesQuery(v, q));
    }).sort((a,b) => String(a.dueDate).localeCompare(String(b.dueDate)));

    tbody.innerHTML = items.map(h => {
      const st = getHomeworkAggregateStatus(h);
      const subs = h.submissions || {};
      const total = Object.keys(subs).length;
      const done = Object.values(subs).filter(s => s.status === 'submitted' || s.status === 'checked').length;
      const canManage = user.role === 'teacher' && h.teacherId === user.id;
      const actions = `
        <div class="table-actions">
          <button class="action-btn" data-action="view-homework" data-id="${escapeHTML(h.id)}" title="View / Review" aria-label="View homework">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
          ${canManage ? `
          <button class="action-btn" data-action="edit-homework" data-id="${escapeHTML(h.id)}" title="Edit" aria-label="Edit homework">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="action-btn danger" data-action="delete-homework" data-id="${escapeHTML(h.id)}" title="Delete" aria-label="Delete homework">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>` : ''}
        </div>
      `;
      return `
        <tr>
          <td>
            <div class="user-cell-meta">
              <p class="user-cell-name">${escapeHTML(h.title)}</p>
              <p class="user-cell-sub">${escapeHTML((h.description || '').slice(0, 60))}${(h.description || '').length > 60 ? '…' : ''}</p>
            </div>
          </td>
          <td>${escapeHTML(getGroupName(h.groupId))}</td>
          <td class="cell-muted">${escapeHTML(getTeacherName(h.teacherId))}</td>
          <td class="cell-muted">${escapeHTML(formatDate(h.dueDate))}</td>
          <td>${statusBadge(st)}</td>
          <td><span class="cell-muted">${done}/${total}</span></td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');
    empty.classList.toggle('hidden', items.length > 0);

    tbody.querySelectorAll('[data-action="view-homework"]').forEach(btn => btn.addEventListener('click', () => openHomeworkDetailModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="edit-homework"]').forEach(btn => btn.addEventListener('click', () => openHomeworkModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-homework"]').forEach(btn => btn.addEventListener('click', () => deleteHomework(btn.dataset.id)));
  }

  function openHomeworkModal(homeworkId = null) {
    const user = getCurrentUser();
    if (!user || user.role !== 'teacher') return showToast('Access denied', 'Only teachers can create or edit homework.', 'error');
    const h = homeworkId ? db.homework.find(x => x.id === homeworkId) : null;
    if (h && h.teacherId !== user.id) return showToast('Access denied', 'You can only edit your own homework.', 'error');
    const isEdit = !!h;
    const myGroups = getGroupsForTeacher(user.id);
    if (myGroups.length === 0) return showToast('No groups assigned', 'You need an assigned group before creating homework.', 'warning');

    const groupOptions = myGroups.map(g => `<option value="${escapeHTML(g.id)}" ${h?.groupId === g.id ? 'selected' : ''}>${escapeHTML(g.name)}</option>`).join('');

    openModal({
      title: isEdit ? 'Edit homework' : 'Create homework',
      subtitle: isEdit ? 'Update the assignment details.' : 'Create a new homework assignment for one of your groups.',
      contentHTML: `
        <form id="homeworkForm" novalidate>
          <div class="field">
            <label for="hwTitle">Title *</label>
            <input type="text" class="input" id="hwTitle" value="${escapeHTML(h?.title || '')}" placeholder="e.g. Algebra Practice Set 5" required>
            <p class="field-error" id="err-hwTitle"></p>
          </div>
          <div class="field">
            <label for="hwDescription">Description *</label>
            <textarea class="input" id="hwDescription" placeholder="Describe the assignment..." required>${escapeHTML(h?.description || '')}</textarea>
            <p class="field-error" id="err-hwDescription"></p>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="hwGroup">Group *</label>
              <select class="input" id="hwGroup">
                <option value="">Select a group</option>
                ${groupOptions}
              </select>
              <p class="field-error" id="err-hwGroup"></p>
            </div>
            <div class="field">
              <label for="hwDueDate">Deadline *</label>
              <input type="date" class="input" id="hwDueDate" value="${escapeHTML(h?.dueDate || '')}" required>
              <p class="field-error" id="err-hwDueDate"></p>
            </div>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="hwCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="hwSaveBtn">${isEdit ? 'Save changes' : 'Create homework'}</button>
      `,
      maxWidth: '680px'
    });
    document.getElementById('hwCancelBtn').addEventListener('click', closeModal);
    document.getElementById('hwSaveBtn').addEventListener('click', () => saveHomework(homeworkId));
  }

  function saveHomework(homeworkId) {
    const user = getCurrentUser();
    if (!user || user.role !== 'teacher') return showToast('Access denied', 'Only teachers can create or edit homework.', 'error');
    const isEdit = !!homeworkId;
    const existing = isEdit ? db.homework.find(x => x.id === homeworkId) : null;
    if (existing && existing.teacherId !== user.id) return showToast('Access denied', 'You can only edit your own homework.', 'error');

    const title = document.getElementById('hwTitle').value.trim();
    const description = document.getElementById('hwDescription').value.trim();
    const groupId = document.getElementById('hwGroup').value;
    const dueDate = document.getElementById('hwDueDate').value;

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    ['err-hwTitle','err-hwDescription','err-hwGroup','err-hwDueDate'].forEach(id => setErr(id, ''));
    if (title.length < 3) setErr('err-hwTitle', 'Please enter a homework title.');
    if (description.length < 5) setErr('err-hwDescription', 'Please enter a description.');
    if (!groupId) setErr('err-hwGroup', 'Please select a group.');
    if (groupId && !(getGroupsForTeacher(user.id).some(g => g.id === groupId))) setErr('err-hwGroup', 'You can only assign homework to your own groups.');
    if (!dueDate) setErr('err-hwDueDate', 'Please select a deadline.');
    if (!ok) return;

    if (isEdit) {
      const idx = db.homework.findIndex(x => x.id === homeworkId);
      if (idx === -1) return showToast('Error', 'Homework not found.', 'error');
      const prev = db.homework[idx];
      // Rebuild submissions for the (possibly new) group, preserving existing statuses
      const newSubs = buildSubmissionsForGroup(groupId, prev.submissions || {});
      db.homework[idx] = { ...prev, title, description, groupId, dueDate, submissions: newSubs };
      addNotification(`Homework "${title}" was updated.`, 'homework');
      showToast('Homework updated', 'Changes have been saved.', 'success');
    } else {
      const subs = buildSubmissionsForGroup(groupId, {});
      db.homework.push({
        id: uid('hw'),
        title, description, groupId,
        teacherId: user.id,
        dueDate,
        createdAt: todayISO(),
        submissions: subs
      });
      addNotification(`New homework "${title}" was assigned to ${getGroupName(groupId)}.`, 'homework');
      showToast('Homework created', 'The assignment has been created.', 'success');
    }
    saveDB();
    closeModal();
    renderHomework();
    if (currentPage === 'dashboard') renderDashboard();
  }

  function buildSubmissionsForGroup(groupId, existingSubs = {}) {
    const students = getStudentsByGroup(groupId);
    const subs = {};
    students.forEach(s => {
      subs[s.id] = existingSubs[s.id] ? { ...existingSubs[s.id] } : { status: 'pending', submittedAt: '', grade: '', feedback: '' };
    });
    return subs;
  }

  async function deleteHomework(homeworkId) {
    const user = getCurrentUser();
    const h = db.homework.find(x => x.id === homeworkId);
    if (!h) return;
    if (!user || user.role !== 'teacher' || h.teacherId !== user.id) {
      return showToast('Access denied', 'You can only delete your own homework.', 'error');
    }
    const ok = await confirmDialog({
      title: 'Delete homework',
      message: `Are you sure you want to delete <strong>${escapeHTML(h.title)}</strong>?`,
      okText: 'Delete homework',
      danger: true
    });
    if (!ok) return;
    db.homework = db.homework.filter(x => x.id !== homeworkId);
    saveDB();
    addNotification(`Homework "${h.title}" was deleted.`, 'warning');
    showToast('Homework deleted', 'The assignment has been removed.', 'success');
    renderHomework();
  }

  function markHomeworkSubmitted(homeworkId) {
    const user = getCurrentUser();
    if (!user || user.role !== 'student') return;
    const h = db.homework.find(x => x.id === homeworkId);
    if (!h) return;
    // Ensure student belongs to group
    const student = getStudentById(user.id);
    if (!student || student.groupId !== h.groupId) {
      return showToast('Access denied', 'You cannot submit this assignment.', 'error');
    }
    if (!h.submissions) h.submissions = {};
    const prev = h.submissions[user.id] || { status: 'pending', submittedAt: '', grade: '', feedback: '' };
    if (prev.status === 'submitted' || prev.status === 'checked') {
      return showToast('Already submitted', 'This homework has already been submitted.', 'info');
    }
    h.submissions[user.id] = { ...prev, status: 'submitted', submittedAt: todayISO() };
    saveDB();
    addNotification(`${student.name} submitted "${h.title}".`, 'homework');
    showToast('Homework submitted', 'Your submission has been marked as submitted.', 'success');
    renderHomework();
    if (currentPage === 'dashboard') renderDashboard();
  }
  function normalizeHomeworkSubmissions(h) {
    const students = getStudentsByGroup(h.groupId);
    if (!h.submissions) h.submissions = {};
    students.forEach(s => {
      if (!h.submissions[s.id]) {
        h.submissions[s.id] = { status: 'pending', submittedAt: '', grade: '', feedback: '' };
      }
    });
    // Remove submissions for students no longer in the group? Keep them to avoid data loss; harmless.
    return h;
  }

  function openHomeworkDetailModal(homeworkId) {
    const user = getCurrentUser();
    const h = db.homework.find(x => x.id === homeworkId);
    if (!h) return;
    // Access control
    if (user.role === 'student') {
      const s = getStudentById(user.id);
      if (!s || s.groupId !== h.groupId) return showToast('Access denied', 'You cannot view this homework.', 'error');
    } else if (user.role === 'teacher') {
      if (h.teacherId !== user.id && !(getGroupsForTeacher(user.id).some(g => g.id === h.groupId))) {
        // Allow if they teach the group (defensive)
        return showToast('Access denied', 'You cannot view this homework.', 'error');
      }
    } else if (!can('view_homework')) {
      return showToast('Access denied', 'You do not have permission.', 'error');
    }

    normalizeHomeworkSubmissions(h);
    saveDB();

    const students = getStudentsByGroup(h.groupId);
    const isOwnerTeacher = user.role === 'teacher' && h.teacherId === user.id;

    if (user.role === 'student') {
      const sub = (h.submissions || {})[user.id] || { status: 'pending', grade: '', feedback: '' };
      const st = getHomeworkStatusForStudent(h, user.id);
      openModal({
        title: h.title,
        subtitle: `${getGroupName(h.groupId)} · Due ${formatDate(h.dueDate)}`,
        contentHTML: `
          <div class="detail-list" style="margin-bottom: 20px;">
            <div class="detail-row"><span class="label">Teacher</span><span class="value">${escapeHTML(getTeacherName(h.teacherId))}</span></div>
            <div class="detail-row"><span class="label">Due date</span><span class="value">${escapeHTML(formatDate(h.dueDate))}</span></div>
            <div class="detail-row"><span class="label">Status</span><span class="value">${statusBadge(st)}</span></div>
            <div class="detail-row"><span class="label">Grade</span><span class="value">${sub.grade ? escapeHTML(sub.grade) : '-'}</span></div>
          </div>
          <div style="margin-bottom: 16px;">
            <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Description</p>
            <p style="font-size:14px;color:var(--text);line-height:1.7;white-space:pre-wrap;">${escapeHTML(h.description || '')}</p>
          </div>
          <div>
            <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Teacher feedback</p>
            <p style="font-size:14px;color:var(--text);line-height:1.7;white-space:pre-wrap;">${escapeHTML(sub.feedback || 'No feedback yet.')}</p>
          </div>
        `,
        footerHTML: `<button class="btn btn-secondary" id="hwDetailCloseBtn">Close</button>`,
        maxWidth: '640px'
      });
      document.getElementById('hwDetailCloseBtn').addEventListener('click', closeModal);
      return;
    }

    // Teacher/admin view with submissions
    const rows = students.map(s => {
      const sub = (h.submissions || {})[s.id] || { status: 'pending', grade: '', feedback: '' };
      const st = getHomeworkStatusForStudent(h, s.id);
      const disabled = !isOwnerTeacher ? 'disabled' : '';
      return `
        <tr data-student-id="${escapeHTML(s.id)}">
          <td>
            <div class="user-cell">
              ${avatarHTML(s.name, 'avatar-sm', s.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name" style="font-size:13px;">${escapeHTML(s.name)}</p>
                <p class="user-cell-sub">${escapeHTML(s.studentId)}</p>
              </div>
            </div>
          </td>
          <td>${statusBadge(st)}</td>
          <td style="min-width:120px;">
            <select class="input input-sm hw-sub-status" ${disabled}>
              <option value="pending" ${sub.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="submitted" ${sub.status === 'submitted' ? 'selected' : ''}>Submitted</option>
              <option value="checked" ${sub.status === 'checked' ? 'selected' : ''}>Checked</option>
            </select>
          </td>
          <td style="min-width:100px;">
            <input type="text" class="input input-sm hw-sub-grade" value="${escapeHTML(sub.grade || '')}" placeholder="Grade" ${disabled}>
          </td>
          <td style="min-width:200px;">
            <input type="text" class="input input-sm hw-sub-feedback" value="${escapeHTML(sub.feedback || '')}" placeholder="Feedback" ${disabled}>
          </td>
        </tr>
      `;
    }).join('');

    openModal({
      title: h.title,
      subtitle: `${getGroupName(h.groupId)} · Due ${formatDate(h.dueDate)} · ${escapeHTML(getTeacherName(h.teacherId))}`,
      contentHTML: `
        <div style="margin-bottom: 18px;">
          <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Description</p>
          <p style="font-size:14px;color:var(--text);line-height:1.7;white-space:pre-wrap;">${escapeHTML(h.description || '')}</p>
        </div>
        <div>
          <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:10px;">Student submissions</p>
          <div class="table-wrap" style="border:1px solid var(--border-light);border-radius:8px;">
            <table class="table" style="min-width:720px;">
              <thead><tr><th>Student</th><th>Current</th><th>Status</th><th>Grade</th><th>Feedback</th></tr></thead>
              <tbody id="hwSubmissionsBody">
                ${rows || '<tr class="table-empty-row"><td colspan="5">No students in this group.</td></tr>'}
              </tbody>
            </table>
          </div>
          ${!isOwnerTeacher ? '<p class="field-hint" style="margin-top:10px;">Only the teacher who created this homework can edit submissions.</p>' : ''}
        </div>
      `,
      footerHTML: isOwnerTeacher
        ? `<button class="btn btn-secondary" id="hwDetailCloseBtn">Cancel</button><button class="btn btn-primary" id="hwDetailSaveBtn">Save reviews</button>`
        : `<button class="btn btn-secondary" id="hwDetailCloseBtn">Close</button>`,
      maxWidth: '980px'
    });

    document.getElementById('hwDetailCloseBtn').addEventListener('click', closeModal);
    const saveBtn = document.getElementById('hwDetailSaveBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => saveHomeworkReviews(homeworkId));
    }
  }

  function saveHomeworkReviews(homeworkId) {
    const user = getCurrentUser();
    const h = db.homework.find(x => x.id === homeworkId);
    if (!h) return;
    if (!user || user.role !== 'teacher' || h.teacherId !== user.id) {
      return showToast('Access denied', 'You can only review your own homework.', 'error');
    }
    const rows = document.querySelectorAll('#hwSubmissionsBody tr[data-student-id]');
    rows.forEach(row => {
      const sid = row.getAttribute('data-student-id');
      const status = row.querySelector('.hw-sub-status')?.value || 'pending';
      const grade = row.querySelector('.hw-sub-grade')?.value.trim() || '';
      const feedback = row.querySelector('.hw-sub-feedback')?.value.trim() || '';
      if (!h.submissions[sid]) h.submissions[sid] = { status: 'pending', submittedAt: '', grade: '', feedback: '' };
      const prev = h.submissions[sid];
      h.submissions[sid] = {
        ...prev,
        status,
        grade,
        feedback,
        submittedAt: (status === 'submitted' || status === 'checked') ? (prev.submittedAt || todayISO()) : prev.submittedAt
      };
    });
    saveDB();
    addNotification(`Homework "${h.title}" reviews were updated.`, 'homework');
    showToast('Reviews saved', 'Homework reviews have been updated.', 'success');
    closeModal();
    renderHomework();
    if (currentPage === 'dashboard') renderDashboard();
  }
  // --------------------------------------------------
  // ATTENDANCE
  // --------------------------------------------------
  function renderAttendance() {
    const user = getCurrentUser();
    if (!user || !can('view_attendance')) { navigateTo('dashboard'); return; }

    const isTeacher = user.role === 'teacher';
    const isStudent = user.role === 'student';
    const canRecord = can('manage_attendance') && (user.role === 'teacher' || user.role === 'superadmin');

    const teacherPanel = document.getElementById('attendanceTeacherPanel');
    teacherPanel.classList.toggle('hidden', !canRecord);

    // Populate group selects
    const recordGroupSelect = document.getElementById('attendanceGroupSelect');
    const historyGroupFilter = document.getElementById('attendanceHistoryGroupFilter');
    const recordGroups = user.role === 'teacher' ? getGroupsForTeacher(user.id) : db.groups;
    const historyGroups = getVisibleGroups();

    if (recordGroupSelect) {
      const current = recordGroupSelect.value;
      recordGroupSelect.innerHTML = '<option value="">Select group</option>' + recordGroups.map(g => `<option value="${escapeHTML(g.id)}">${escapeHTML(g.name)}</option>`).join('');
      if (recordGroups.some(g => g.id === current)) recordGroupSelect.value = current;
    }
    if (historyGroupFilter) {
      const current = historyGroupFilter.value;
      historyGroupFilter.innerHTML = '<option value="">All groups</option>' + historyGroups.map(g => `<option value="${escapeHTML(g.id)}">${escapeHTML(g.name)}</option>`).join('');
      if (historyGroups.some(g => g.id === current)) historyGroupFilter.value = current;
    }

    // Default date
    const dateInput = document.getElementById('attendanceDateInput');
    if (dateInput && !dateInput.value) dateInput.value = todayISO();

    // Show/hide actions column in history
    document.querySelectorAll('.col-attendance-actions').forEach(el => { el.style.display = canRecord ? '' : 'none'; });

    renderAttendanceSummary();
    renderAttendanceHistory();

    // If teacher panel is visible but no list loaded, show placeholder
    if (canRecord) {
      const tbody = document.getElementById('attendanceMarkTableBody');
      if (tbody && tbody.children.length === 0) {
        tbody.innerHTML = '<tr class="table-empty-row"><td colspan="4">Select a group and date to load students.</td></tr>';
      }
    }
  }

  function renderAttendanceSummary() {
    const user = getCurrentUser();
    const container = document.getElementById('attendanceSummaryCards');
    if (!container) return;

    if (user.role === 'student') {
      const stats = computeStudentAttendanceStats(user.id);
      container.innerHTML = `
        <div class="stats-grid" style="margin-bottom: 20px;">
          <div class="stat-card">
            <div class="stat-icon green">${iconCalendar()}</div>
            <div class="stat-meta">
              <p class="stat-label">Attendance rate</p>
              <p class="stat-value">${stats.total ? stats.percent + '%' : 'N/A'}</p>
              <p class="stat-note">${stats.present} of ${stats.total} sessions</p>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon blue">${iconCheck()}</div>
            <div class="stat-meta">
              <p class="stat-label">Present</p>
              <p class="stat-value">${stats.present}</p>
              <p class="stat-note">Including late arrivals</p>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon rose">${iconUsers()}</div>
            <div class="stat-meta">
              <p class="stat-label">Absences</p>
              <p class="stat-value">${stats.absent}</p>
              <p class="stat-note">Recorded absences</p>
            </div>
          </div>
          <div class="stat-card">
            <div class="stat-icon amber">${iconChart()}</div>
            <div class="stat-meta">
              <p class="stat-label">Late</p>
              <p class="stat-value">${stats.late}</p>
              <p class="stat-note">Late arrivals</p>
            </div>
          </div>
        </div>
      `;
      return;
    }

    // For teacher/admin/superadmin show a compact summary
    const groupFilter = document.getElementById('attendanceHistoryGroupFilter')?.value || '';
    let visible = getVisibleAttendance();
    if (groupFilter) visible = visible.filter(a => a.groupId === groupFilter);
    const total = visible.length;
    const present = visible.filter(a => a.status === 'present' || a.status === 'late').length;
    const absent = visible.filter(a => a.status === 'absent').length;
    const rate = total ? Math.round((present / total) * 100) : 0;
    container.innerHTML = `
      <div class="stats-grid" style="margin-bottom: 20px;">
        <div class="stat-card">
          <div class="stat-icon green">${iconCalendar()}</div>
          <div class="stat-meta">
            <p class="stat-label">Overall attendance</p>
            <p class="stat-value">${total ? rate + '%' : 'N/A'}</p>
            <p class="stat-note">Across visible records</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon blue">${iconCheck()}</div>
          <div class="stat-meta">
            <p class="stat-label">Present records</p>
            <p class="stat-value">${present}</p>
            <p class="stat-note">Present or late</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon rose">${iconUsers()}</div>
          <div class="stat-meta">
            <p class="stat-label">Absent records</p>
            <p class="stat-value">${absent}</p>
            <p class="stat-note">Total absences</p>
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-icon amber">${iconChart()}</div>
          <div class="stat-meta">
            <p class="stat-label">Total records</p>
            <p class="stat-value">${total}</p>
            <p class="stat-note">Attendance entries</p>
          </div>
        </div>
      </div>
    `;
  }

  function loadAttendanceForMarking() {
    const user = getCurrentUser();
    if (!can('manage_attendance')) return showToast('Access denied', 'You do not have permission to record attendance.', 'error');
    const groupId = document.getElementById('attendanceGroupSelect').value;
    const date = document.getElementById('attendanceDateInput').value;
    const tbody = document.getElementById('attendanceMarkTableBody');

    if (!groupId) { showToast('Select a group', 'Please choose a group first.', 'warning'); return; }
    if (!date) { showToast('Select a date', 'Please choose a date.', 'warning'); return; }

    // Permission: teacher can only record for own groups
    if (user.role === 'teacher' && !getGroupsForTeacher(user.id).some(g => g.id === groupId)) {
      return showToast('Access denied', 'You can only record attendance for your own groups.', 'error');
    }

    const students = getStudentsByGroup(groupId);
    if (students.length === 0) {
      tbody.innerHTML = '<tr class="table-empty-row"><td colspan="4">No students in this group.</td></tr>';
      return;
    }

    const existing = db.attendance.filter(a => a.groupId === groupId && a.date === date);
    tbody.innerHTML = students.map(s => {
      const rec = existing.find(a => a.studentId === s.id);
      const status = rec ? rec.status : 'present';
      const note = rec ? (rec.note || '') : '';
      return `
        <tr data-student-id="${escapeHTML(s.id)}">
          <td>
            <div class="user-cell">
              ${avatarHTML(s.name, 'avatar-sm', s.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name" style="font-size:13px;">${escapeHTML(s.name)}</p>
              </div>
            </div>
          </td>
          <td class="cell-muted">${escapeHTML(s.studentId)}</td>
          <td>
            <select class="input input-sm attendance-status-select">
              <option value="present" ${status === 'present' ? 'selected' : ''}>Present</option>
              <option value="absent" ${status === 'absent' ? 'selected' : ''}>Absent</option>
              <option value="late" ${status === 'late' ? 'selected' : ''}>Late</option>
            </select>
          </td>
          <td>
            <input type="text" class="input input-sm attendance-note-input" value="${escapeHTML(note)}" placeholder="Optional note">
          </td>
        </tr>
      `;
    }).join('');
  }

  function saveAttendance() {
    const user = getCurrentUser();
    if (!can('manage_attendance')) return showToast('Access denied', 'You do not have permission to record attendance.', 'error');
    const groupId = document.getElementById('attendanceGroupSelect').value;
    const date = document.getElementById('attendanceDateInput').value;
    if (!groupId || !date) return showToast('Missing information', 'Select a group and date first.', 'warning');
    if (user.role === 'teacher' && !getGroupsForTeacher(user.id).some(g => g.id === groupId)) {
      return showToast('Access denied', 'You can only record attendance for your own groups.', 'error');
    }

    const rows = document.querySelectorAll('#attendanceMarkTableBody tr[data-student-id]');
    if (rows.length === 0) return showToast('Nothing to save', 'Load the student list first.', 'warning');

    rows.forEach(row => {
      const studentId = row.getAttribute('data-student-id');
      const status = row.querySelector('.attendance-status-select').value;
      const note = row.querySelector('.attendance-note-input').value.trim();
      const existingIdx = db.attendance.findIndex(a => a.groupId === groupId && a.date === date && a.studentId === studentId);
      if (existingIdx >= 0) {
        db.attendance[existingIdx] = { ...db.attendance[existingIdx], status, note };
      } else {
        db.attendance.push({ id: uid('att'), date, groupId, studentId, status, note });
      }
    });

    saveDB();
    addNotification(`Attendance saved for ${getGroupName(groupId)} (${formatDate(date)}).`, 'attendance');
    showToast('Attendance saved', 'Attendance records have been saved.', 'success');
    renderAttendanceSummary();
    renderAttendanceHistory();
  }

  function renderAttendanceHistory() {
    const user = getCurrentUser();
    const tbody = document.getElementById('attendanceHistoryTableBody');
    const empty = document.getElementById('attendanceHistoryEmpty');
    const groupFilter = document.getElementById('attendanceHistoryGroupFilter')?.value || '';
    const canRecord = can('manage_attendance') && (user.role === 'teacher' || user.role === 'superadmin');

    let items = getVisibleAttendance();
    if (groupFilter) items = items.filter(a => a.groupId === groupFilter);
    items.sort((a, b) => {
      const d = String(b.date).localeCompare(String(a.date));
      if (d !== 0) return d;
      return getStudentName(a.studentId).localeCompare(getStudentName(b.studentId));
    });

    // Limit to reasonable number for display
    const display = items.slice(0, 100);

    tbody.innerHTML = display.map(a => {
      const canEditRow = canRecord && (user.role === 'superadmin' || (user.role === 'teacher' && getGroupsForTeacher(user.id).some(g => g.id === a.groupId)));
      return `
        <tr>
          <td class="cell-muted">${escapeHTML(formatDate(a.date))}</td>
          <td>
            <div class="user-cell">
              ${avatarHTML(getStudentName(a.studentId), 'avatar-sm', getStudentById(a.studentId)?.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name" style="font-size:13px;">${escapeHTML(getStudentName(a.studentId))}</p>
                <p class="user-cell-sub">${escapeHTML(getStudentById(a.studentId)?.studentId || '')}</p>
              </div>
            </div>
          </td>
          <td>${escapeHTML(getGroupName(a.groupId))}</td>
          <td>${statusBadge(a.status)}</td>
          <td class="cell-muted">${escapeHTML(a.note || '-')}</td>
          <td class="col-attendance-actions" style="${canRecord ? '' : 'display:none;'}">
            ${canEditRow ? `
              <div class="table-actions">
                <button class="action-btn" data-action="edit-attendance" data-id="${escapeHTML(a.id)}" title="Edit" aria-label="Edit attendance record">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                </button>
                <button class="action-btn danger" data-action="delete-attendance" data-id="${escapeHTML(a.id)}" title="Delete" aria-label="Delete attendance record">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </div>
            ` : '<span class="cell-muted">-</span>'}
          </td>
        </tr>
      `;
    }).join('');

    empty.classList.toggle('hidden', display.length > 0);

    tbody.querySelectorAll('[data-action="edit-attendance"]').forEach(btn => btn.addEventListener('click', () => openAttendanceEditModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-attendance"]').forEach(btn => btn.addEventListener('click', () => deleteAttendanceRecord(btn.dataset.id)));
  }

  function openAttendanceEditModal(recordId) {
    const user = getCurrentUser();
    if (!can('manage_attendance')) return showToast('Access denied', 'You do not have permission.', 'error');
    const rec = db.attendance.find(a => a.id === recordId);
    if (!rec) return;
    if (user.role === 'teacher' && !getGroupsForTeacher(user.id).some(g => g.id === rec.groupId)) {
      return showToast('Access denied', 'You can only edit attendance for your groups.', 'error');
    }
    openModal({
      title: 'Edit attendance record',
      subtitle: `${getStudentName(rec.studentId)} · ${formatDate(rec.date)}`,
      contentHTML: `
        <form id="attEditForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="attEditStatus">Status</label>
              <select class="input" id="attEditStatus">
                <option value="present" ${rec.status === 'present' ? 'selected' : ''}>Present</option>
                <option value="absent" ${rec.status === 'absent' ? 'selected' : ''}>Absent</option>
                <option value="late" ${rec.status === 'late' ? 'selected' : ''}>Late</option>
              </select>
            </div>
            <div class="field">
              <label for="attEditNote">Note</label>
              <input type="text" class="input" id="attEditNote" value="${escapeHTML(rec.note || '')}" placeholder="Optional note">
            </div>
          </div>
        </form>
      `,
      footerHTML: `<button class="btn btn-secondary" id="attEditCancel">Cancel</button><button class="btn btn-primary" id="attEditSave">Save</button>`
    });
    document.getElementById('attEditCancel').addEventListener('click', closeModal);
    document.getElementById('attEditSave').addEventListener('click', () => {
      rec.status = document.getElementById('attEditStatus').value;
      rec.note = document.getElementById('attEditNote').value.trim();
      saveDB();
      closeModal();
      showToast('Attendance updated', 'The record has been updated.', 'success');
      renderAttendanceSummary();
      renderAttendanceHistory();
    });
  }

  async function deleteAttendanceRecord(recordId) {
    const user = getCurrentUser();
    if (!can('manage_attendance')) return showToast('Access denied', 'You do not have permission.', 'error');
    const rec = db.attendance.find(a => a.id === recordId);
    if (!rec) return;
    if (user.role === 'teacher' && !getGroupsForTeacher(user.id).some(g => g.id === rec.groupId)) {
      return showToast('Access denied', 'You can only delete attendance for your groups.', 'error');
    }
    const ok = await confirmDialog({
      title: 'Delete attendance record',
      message: `Delete the attendance record for <strong>${escapeHTML(getStudentName(rec.studentId))}</strong> on ${escapeHTML(formatDate(rec.date))}?`,
      okText: 'Delete record',
      danger: true
    });
    if (!ok) return;
    db.attendance = db.attendance.filter(a => a.id !== recordId);
    saveDB();
    showToast('Record deleted', 'Attendance record has been removed.', 'success');
    renderAttendanceSummary();
    renderAttendanceHistory();
  }
  // --------------------------------------------------
  // RESULTS
  // --------------------------------------------------
  function renderResults() {
    const user = getCurrentUser();
    if (!user || !can('view_results')) { navigateTo('dashboard'); return; }

    const q = normalize(document.getElementById('resultsSearchInput')?.value || '');
    const groupFilter = document.getElementById('resultsGroupFilter')?.value || '';

    const groupSelect = document.getElementById('resultsGroupFilter');
    const visibleGroups = getVisibleGroups();
    if (groupSelect) {
      const current = groupSelect.value;
      groupSelect.innerHTML = '<option value="">All groups</option>' + visibleGroups.map(g => `<option value="${escapeHTML(g.id)}">${escapeHTML(g.name)}</option>`).join('');
      if (visibleGroups.some(g => g.id === current)) groupSelect.value = current;
    }
    const activeGroup = document.getElementById('resultsGroupFilter')?.value || '';

    const tbody = document.getElementById('resultsTableBody');
    const empty = document.getElementById('resultsEmpty');
    const items = getVisibleResults().filter(r => {
      if (activeGroup && r.groupId !== activeGroup) return false;
      if (!q) return true;
      return [getStudentName(r.studentId), getGroupName(r.groupId), r.subject, r.assessment, r.grade, r.feedback, getTeacherName(r.teacherId)]
        .some(v => includesQuery(v, q));
    }).sort((a,b) => String(b.date).localeCompare(String(a.date)));

    tbody.innerHTML = items.map(r => {
      const canManage = user.role === 'teacher' && r.teacherId === user.id;
      const actions = canManage ? `
        <div class="table-actions">
          <button class="action-btn" data-action="edit-result" data-id="${escapeHTML(r.id)}" title="Edit" aria-label="Edit result">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="action-btn danger" data-action="delete-result" data-id="${escapeHTML(r.id)}" title="Delete" aria-label="Delete result">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
          </button>
        </div>
      ` : `
        <div class="table-actions">
          <button class="action-btn" data-action="view-result" data-id="${escapeHTML(r.id)}" title="View" aria-label="View result">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.7"/></svg>
          </button>
        </div>
      `;

      return `
        <tr>
          <td>
            <div class="user-cell">
              ${avatarHTML(getStudentName(r.studentId), 'avatar-sm', getStudentById(r.studentId)?.photo || '')}
              <div class="user-cell-meta">
                <p class="user-cell-name" style="font-size:13px;">${escapeHTML(getStudentName(r.studentId))}</p>
                <p class="user-cell-sub">${escapeHTML(getStudentById(r.studentId)?.studentId || '')}</p>
              </div>
            </div>
          </td>
          <td>${escapeHTML(getGroupName(r.groupId))}</td>
          <td>${escapeHTML(r.subject || '-')}</td>
          <td>${escapeHTML(r.assessment || '-')}</td>
          <td><span class="badge ${gradeBadgeClass(r.grade)}">${escapeHTML(r.grade)}</span>${r.score !== '' && r.score !== null && r.score !== undefined ? `<span class="cell-muted" style="margin-left:6px;font-size:12px;">${escapeHTML(String(r.score))}%</span>` : ''}</td>
          <td class="cell-muted">${escapeHTML(formatDate(r.date))}</td>
          <td class="cell-muted">${escapeHTML(getTeacherName(r.teacherId))}</td>
          <td>${actions}</td>
        </tr>
      `;
    }).join('');

    empty.classList.toggle('hidden', items.length > 0);

    tbody.querySelectorAll('[data-action="edit-result"]').forEach(btn => btn.addEventListener('click', () => openResultModal(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="delete-result"]').forEach(btn => btn.addEventListener('click', () => deleteResult(btn.dataset.id)));
    tbody.querySelectorAll('[data-action="view-result"]').forEach(btn => btn.addEventListener('click', () => openResultDetailModal(btn.dataset.id)));
  }

  function openResultDetailModal(resultId) {
    const r = db.results.find(x => x.id === resultId);
    if (!r) return;
    const user = getCurrentUser();
    // Access check
    if (user.role === 'student' && r.studentId !== user.id) return showToast('Access denied', 'You can only view your own results.', 'error');
    if (user.role === 'teacher' && r.teacherId !== user.id && !teacherTeachesStudent(user.id, r.studentId)) {
      return showToast('Access denied', 'You cannot view this result.', 'error');
    }
    openModal({
      title: r.assessment || 'Result details',
      subtitle: `${getStudentName(r.studentId)} · ${getGroupName(r.groupId)}`,
      contentHTML: `
        <div class="detail-list">
          <div class="detail-row"><span class="label">Student</span><span class="value">${escapeHTML(getStudentName(r.studentId))}</span></div>
          <div class="detail-row"><span class="label">Subject</span><span class="value">${escapeHTML(r.subject || '-')}</span></div>
          <div class="detail-row"><span class="label">Assessment</span><span class="value">${escapeHTML(r.assessment || '-')}</span></div>
          <div class="detail-row"><span class="label">Grade</span><span class="value"><span class="badge ${gradeBadgeClass(r.grade)}">${escapeHTML(r.grade)}</span></span></div>
          <div class="detail-row"><span class="label">Score</span><span class="value">${r.score !== '' && r.score !== null && r.score !== undefined ? escapeHTML(String(r.score)) + '%' : '-'}</span></div>
          <div class="detail-row"><span class="label">Date</span><span class="value">${escapeHTML(formatDate(r.date))}</span></div>
          <div class="detail-row"><span class="label">Teacher</span><span class="value">${escapeHTML(getTeacherName(r.teacherId))}</span></div>
        </div>
        <div style="margin-top:18px;">
          <p style="font-size:12px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Teacher feedback</p>
          <p style="font-size:14px;color:var(--text);line-height:1.7;white-space:pre-wrap;">${escapeHTML(r.feedback || 'No feedback provided.')}</p>
        </div>
      `,
      footerHTML: `<button class="btn btn-secondary" id="resultDetailCloseBtn">Close</button>`
    });
    document.getElementById('resultDetailCloseBtn').addEventListener('click', closeModal);
  }

  function openResultModal(resultId = null) {
    const user = getCurrentUser();
    if (!user || user.role !== 'teacher') return showToast('Access denied', 'Only teachers can add or edit results.', 'error');
    const r = resultId ? db.results.find(x => x.id === resultId) : null;
    if (r && r.teacherId !== user.id) return showToast('Access denied', 'You can only edit your own results.', 'error');
    const isEdit = !!r;

    const myGroups = getGroupsForTeacher(user.id);
    const myStudents = getStudentsForTeacher(user.id);
    if (myStudents.length === 0) return showToast('No students available', 'You need students in your groups before adding results.', 'warning');

    const studentOptions = myStudents.map(s => `<option value="${escapeHTML(s.id)}" ${r?.studentId === s.id ? 'selected' : ''}>${escapeHTML(s.name)} (${escapeHTML(getGroupName(s.groupId))})</option>`).join('');
    const subjectOptions = [user.subject, 'Mathematics', 'English Language', 'Science', 'History', 'Art'].filter((v, i, a) => v && a.indexOf(v) === i);
    const subjectSelect = subjectOptions.map(s => `<option value="${escapeHTML(s)}" ${r?.subject === s ? 'selected' : ''}>${escapeHTML(s)}</option>`).join('');

    openModal({
      title: isEdit ? 'Edit result' : 'Add result',
      subtitle: isEdit ? 'Update the student result and feedback.' : 'Record a new grade for one of your students.',
      contentHTML: `
        <form id="resultForm" novalidate>
          <div class="form-row">
            <div class="field">
              <label for="resultStudent">Student *</label>
              <select class="input" id="resultStudent">
                <option value="">Select a student</option>
                ${studentOptions}
              </select>
              <p class="field-error" id="err-resultStudent"></p>
            </div>
            <div class="field">
              <label for="resultSubject">Subject *</label>
              <select class="input" id="resultSubject">
                <option value="">Select a subject</option>
                ${subjectSelect}
              </select>
              <p class="field-error" id="err-resultSubject"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="resultAssessment">Assessment *</label>
              <input type="text" class="input" id="resultAssessment" value="${escapeHTML(r?.assessment || '')}" placeholder="e.g. Midterm Exam">
              <p class="field-error" id="err-resultAssessment"></p>
            </div>
            <div class="field">
              <label for="resultDate">Date *</label>
              <input type="date" class="input" id="resultDate" value="${escapeHTML(r?.date || todayISO())}">
              <p class="field-error" id="err-resultDate"></p>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="resultGrade">Grade *</label>
              <select class="input" id="resultGrade">
                <option value="">Select grade</option>
                ${['A+','A','A-','B+','B','B-','C+','C','C-','D','F'].map(g => `<option value="${g}" ${r?.grade === g ? 'selected' : ''}>${g}</option>`).join('')}
              </select>
              <p class="field-error" id="err-resultGrade"></p>
            </div>
            <div class="field">
              <label for="resultScore">Score (%)</label>
              <input type="number" class="input" id="resultScore" min="0" max="100" value="${r?.score !== undefined && r?.score !== '' ? escapeHTML(String(r.score)) : ''}" placeholder="e.g. 92">
              <p class="field-error" id="err-resultScore"></p>
            </div>
          </div>
          <div class="field">
            <label for="resultFeedback">Feedback</label>
            <textarea class="input" id="resultFeedback" placeholder="Write feedback for the student...">${escapeHTML(r?.feedback || '')}</textarea>
          </div>
        </form>
      `,
      footerHTML: `
        <button class="btn btn-secondary" id="resultCancelBtn">Cancel</button>
        <button class="btn btn-primary" id="resultSaveBtn">${isEdit ? 'Save changes' : 'Save result'}</button>
      `,
      maxWidth: '720px'
    });
    document.getElementById('resultCancelBtn').addEventListener('click', closeModal);
    document.getElementById('resultSaveBtn').addEventListener('click', () => saveResult(resultId));
  }

  function saveResult(resultId) {
    const user = getCurrentUser();
    if (!user || user.role !== 'teacher') return showToast('Access denied', 'Only teachers can add or edit results.', 'error');
    const isEdit = !!resultId;
    const existing = isEdit ? db.results.find(x => x.id === resultId) : null;
    if (existing && existing.teacherId !== user.id) return showToast('Access denied', 'You can only edit your own results.', 'error');

    const studentId = document.getElementById('resultStudent').value;
    const subject = document.getElementById('resultSubject').value;
    const assessment = document.getElementById('resultAssessment').value.trim();
    const date = document.getElementById('resultDate').value;
    const grade = document.getElementById('resultGrade').value;
    const scoreRaw = document.getElementById('resultScore').value;
    const feedback = document.getElementById('resultFeedback').value.trim();
    const score = scoreRaw === '' ? '' : Number(scoreRaw);

    let ok = true;
    const setErr = (id, msg) => { const el = document.getElementById(id); if (el) el.textContent = msg; if (msg) ok = false; };
    ['err-resultStudent','err-resultSubject','err-resultAssessment','err-resultDate','err-resultGrade','err-resultScore'].forEach(id => setErr(id, ''));
    if (!studentId) setErr('err-resultStudent', 'Please select a student.');
    if (studentId && !teacherTeachesStudent(user.id, studentId)) setErr('err-resultStudent', 'You can only grade students in your groups.');
    if (!subject) setErr('err-resultSubject', 'Please select a subject.');
    if (assessment.length < 2) setErr('err-resultAssessment', 'Please enter an assessment name.');
    if (!date) setErr('err-resultDate', 'Please select a date.');
    if (!grade) setErr('err-resultGrade', 'Please select a grade.');
    if (score !== '' && (Number.isNaN(score) || score < 0 || score > 100)) setErr('err-resultScore', 'Score must be between 0 and 100.');
    if (!ok) return;

    const student = getStudentById(studentId);
    const payload = {
      studentId,
      groupId: student?.groupId || '',
      subject,
      assessment,
      grade,
      score,
      date,
      teacherId: user.id,
      feedback
    };

    if (isEdit) {
      const idx = db.results.findIndex(x => x.id === resultId);
      if (idx === -1) return showToast('Error', 'Result not found.', 'error');
      db.results[idx] = { ...db.results[idx], ...payload };
      addNotification(`Result updated for ${getStudentName(studentId)} (${subject}).`, 'result');
      showToast('Result updated', 'Changes have been saved.', 'success');
    } else {
      db.results.push({ id: uid('res'), ...payload });
      addNotification(`New result added for ${getStudentName(studentId)} (${subject}).`, 'result');
      showToast('Result saved', 'The result has been recorded.', 'success');
    }
    saveDB();
    closeModal();
    renderResults();
    if (currentPage === 'dashboard') renderDashboard();
  }

  async function deleteResult(resultId) {
    const user = getCurrentUser();
    const r = db.results.find(x => x.id === resultId);
    if (!r) return;
    if (!user || user.role !== 'teacher' || r.teacherId !== user.id) {
      return showToast('Access denied', 'You can only delete your own results.', 'error');
    }
    const ok = await confirmDialog({
      title: 'Delete result',
      message: `Delete the result <strong>${escapeHTML(r.assessment)}</strong> for <strong>${escapeHTML(getStudentName(r.studentId))}</strong>?`,
      okText: 'Delete result',
      danger: true
    });
    if (!ok) return;
    db.results = db.results.filter(x => x.id !== resultId);
    saveDB();
    showToast('Result deleted', 'The result has been removed.', 'success');
    renderResults();
  }
  // --------------------------------------------------
  // PROFILE
  // --------------------------------------------------
  function renderProfile() {
    const user = getCurrentUser();
    if (!user) return;
    const name = user.name;
    renderAvatarElement(document.getElementById('profileAvatar'), name, user.photo || '');
    document.getElementById('profileCardName').textContent = name;
    document.getElementById('profileCardRole').textContent = getRoleLabel(user.role);
    document.getElementById('profileCardStatus').textContent = (user.status || 'active') === 'active' ? 'Active' : 'Inactive';
    document.getElementById('profileCardStatus').className = 'badge ' + ((user.status || 'active') === 'active' ? 'badge-green' : 'badge-gray');

    document.getElementById('profileMetaId').textContent = user.studentId || user.id || '-';
    document.getElementById('profileMetaUsername').textContent = user.username || '-';
    document.getElementById('profileMetaSince').textContent = formatDate(user.createdAt || user.enrollmentDate || '2025-01-01');

    const rows = [];
    rows.push({ label: 'Full name', value: user.name });
    rows.push({ label: 'Email address', value: user.email || '-' });
    rows.push({ label: 'Phone number', value: user.phone || '-' });
    rows.push({ label: 'Role', value: getRoleLabel(user.role) });

    if (user.role === 'teacher') {
      rows.push({ label: 'Subject / specialization', value: user.subject || '-' });
      const groups = getGroupsForTeacher(user.id).map(g => g.name);
      rows.push({ label: 'Assigned groups', value: groups.length ? groups.join(', ') : 'No groups assigned' });
    }
    if (user.role === 'student') {
      rows.push({ label: 'Student ID', value: user.studentId || '-' });
      rows.push({ label: 'Group', value: getGroupName(user.groupId) });
      rows.push({ label: 'Enrollment date', value: formatDate(user.enrollmentDate) });
      const att = computeStudentAttendanceStats(user.id);
      rows.push({ label: 'Attendance', value: att.total ? `${att.percent}% (${att.present}/${att.total} sessions)` : 'No records' });
      const avg = computeAverageScore(user.id);
      rows.push({ label: 'Average score', value: avg !== null ? `${avg}%` : 'No results yet' });
    }
    if (user.role === 'admin' || user.role === 'superadmin') {
      rows.push({ label: 'Account status', value: (user.status || 'active') === 'active' ? 'Active' : 'Inactive' });
    }

    document.getElementById('profileDetailGrid').innerHTML = rows.map(r => `
      <div class="detail-item">
        <span class="detail-label">${escapeHTML(r.label)}</span>
        <p class="detail-value">${escapeHTML(r.value)}</p>
      </div>
    `).join('');
  }

  function updateCurrentUserPhoto(photo) {
    const user = getCurrentUser();
    if (!user) return;
    if (photo && !isSafePhoto(photo)) {
      showToast('Invalid photo', 'Please choose a valid image file.', 'error');
      return;
    }
    if (user.role === 'superadmin') {
      const prev = db.settings.superadminPhoto || '';
      db.settings.superadminPhoto = photo;
      try {
        saveDB();
      } catch (err) {
        db.settings.superadminPhoto = prev;
        return showToast('Could not save photo', 'The image is too large for browser storage.', 'error');
      }
    } else {
      const collection = user.role === 'admin' ? db.admins : user.role === 'teacher' ? db.teachers : db.students;
      const record = collection.find(x => x.id === user.id);
      if (!record) return;
      const prev = record.photo || '';
      record.photo = photo;
      try {
        saveDB();
      } catch (err) {
        record.photo = prev;
        return showToast('Could not save photo', 'The image is too large for browser storage.', 'error');
      }
    }
    updateUserChrome();
    renderProfile();
    showToast(photo ? 'Profile photo updated' : 'Profile photo removed', photo ? 'Your new photo is now visible.' : 'Your initials avatar has been restored.', 'success');
  }

  function bindProfilePhotoControls() {
    const photoBtn = document.getElementById('profilePhotoBtn');
    const photoInput = document.getElementById('profilePhotoInput');
    const removeBtn = document.getElementById('profilePhotoRemoveBtn');
    if (!photoBtn || !photoInput) return;

    photoBtn.addEventListener('click', () => photoInput.click());
    removeBtn.addEventListener('click', () => {
      if (!getCurrentUser()?.photo) return showToast('No photo set', 'There is no profile photo to remove.', 'info');
      updateCurrentUserPhoto('');
    });
    photoInput.addEventListener('change', () => {
      const file = photoInput.files && photoInput.files[0];
      photoInput.value = '';
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        return showToast('Invalid file', 'Please choose an image file (PNG, JPG, WebP, or GIF).', 'error');
      }
      if (file.size > 900 * 1024) {
        return showToast('Image too large', 'Please choose an image smaller than 900 KB.', 'error');
      }
      const reader = new FileReader();
      reader.onload = () => updateCurrentUserPhoto(String(reader.result || ''));
      reader.onerror = () => showToast('Photo error', 'The image could not be read.', 'error');
      reader.readAsDataURL(file);
    });
  }

  // --------------------------------------------------
  // GLOBAL SEARCH
  // --------------------------------------------------
  function handleGlobalSearch(query) {
    const q = normalize(query);
    if (!q) return;
    const user = getCurrentUser();
    if (!user) return;

    // Decide where to go based on role and matches
    const canStudents = can('view_students');
    const canTeachers = can('view_teachers');
    const canGroups = can('view_groups');
    const canHw = can('view_homework');

    const studentMatch = canStudents && db.students.some(s => [s.name, s.studentId, s.email].some(v => includesQuery(v, q)));
    const teacherMatch = canTeachers && db.teachers.some(t => [t.name, t.email, t.subject].some(v => includesQuery(v, q)));
    const groupMatch = canGroups && db.groups.some(g => [g.name, g.subject].some(v => includesQuery(v, q)));
    const hwMatch = canHw && getVisibleHomework().some(h => [h.title, h.description].some(v => includesQuery(v, q)));

    // Prefer students, then teachers, then groups, then homework
    if (studentMatch) { navigateTo('students', { search: query }); return; }
    if (teacherMatch) { navigateTo('teachers', { search: query }); return; }
    if (groupMatch) { navigateTo('groups', { search: query }); return; }
    if (hwMatch) { navigateTo('homework', { search: query }); return; }

    // Fallback: go to a sensible page and show toast
    if (user.role === 'student') { navigateTo('homework', { search: query }); }
    else if (user.role === 'teacher') { navigateTo('myGroups'); }
    else { navigateTo('students', { search: query }); }
    showToast('No exact match', 'Try a different search term.', 'info');
  }

  // --------------------------------------------------
  // EVENT BINDINGS
  // --------------------------------------------------
  function bindEvents() {
    // Login
    document.getElementById('loginForm').addEventListener('submit', onLoginSubmit);
    document.getElementById('passwordToggle').addEventListener('click', togglePasswordVisibility);

    // Demo credential buttons
    document.querySelectorAll('.demo-cred').forEach(btn => {
      btn.addEventListener('click', () => {
        document.getElementById('loginIdentifier').value = btn.dataset.username || '';
        document.getElementById('loginPassword').value = btn.dataset.password || '';
        clearLoginErrors();
      });
    });

    // Sidebar / nav
    document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.page));
    });
    document.getElementById('logoutBtnSidebar').addEventListener('click', logout);
    document.getElementById('mobileMenuBtn').addEventListener('click', openSidebarMobile);
    document.getElementById('sidebarCloseMobile').addEventListener('click', closeSidebarMobile);
    document.getElementById('sidebarOverlay').addEventListener('click', closeSidebarMobile);

    // Topbar search
    document.getElementById('globalSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const q = e.target.value.trim();
        if (q) handleGlobalSearch(q);
      }
    });

    // Notifications
    document.getElementById('notificationBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      const panel = document.getElementById('notificationPanel');
      const isOpen = panel.classList.toggle('show');
      document.getElementById('notificationBtn').setAttribute('aria-expanded', String(isOpen));
    });
    document.getElementById('markNotificationsRead').addEventListener('click', (e) => {
      e.stopPropagation();
      markAllNotificationsRead();
    });
    document.addEventListener('click', (e) => {
      const wrap = document.querySelector('.notification-wrap');
      if (wrap && !wrap.contains(e.target)) {
        document.getElementById('notificationPanel').classList.remove('show');
        document.getElementById('notificationBtn').setAttribute('aria-expanded', 'false');
      }
    });

    // Modal close
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalOverlay').addEventListener('click', (e) => {
      if (e.target === document.getElementById('modalOverlay')) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (document.getElementById('confirmOverlay').classList.contains('show')) return; // confirm handles its own
        if (document.getElementById('modalOverlay').classList.contains('show')) closeModal();
        closeSidebarMobile();
        document.getElementById('notificationPanel').classList.remove('show');
      }
    });

    // Page-specific actions
    document.getElementById('addAdminBtn').addEventListener('click', () => openAdminModal());
    document.getElementById('addTeacherBtn').addEventListener('click', () => openTeacherModal());
    document.getElementById('addStudentBtn').addEventListener('click', () => openStudentModal());
    document.getElementById('addGroupBtn').addEventListener('click', () => openGroupModal());
    document.getElementById('addHomeworkBtn').addEventListener('click', () => openHomeworkModal());
    document.getElementById('addResultBtn').addEventListener('click', () => openResultModal());

    // Filters / searches
    document.getElementById('adminSearchInput').addEventListener('input', debounce(renderAdministrators, 200));
    document.getElementById('teacherSearchInput').addEventListener('input', debounce(renderTeachers, 200));
    document.getElementById('teacherSubjectFilter').addEventListener('change', renderTeachers);
    document.getElementById('studentSearchInput').addEventListener('input', debounce(renderStudents, 200));
    document.getElementById('studentGroupFilter').addEventListener('change', renderStudents);
    document.getElementById('studentStatusFilter').addEventListener('change', renderStudents);
    document.getElementById('groupSearchInput').addEventListener('input', debounce(renderGroups, 200));
    document.getElementById('homeworkSearchInput').addEventListener('input', debounce(renderHomework, 200));
    document.getElementById('homeworkGroupFilter').addEventListener('change', renderHomework);
    document.getElementById('homeworkStatusFilter').addEventListener('change', renderHomework);
    document.getElementById('resultsSearchInput').addEventListener('input', debounce(renderResults, 200));
    document.getElementById('resultsGroupFilter').addEventListener('change', renderResults);

    // Attendance
    document.getElementById('loadAttendanceBtn').addEventListener('click', loadAttendanceForMarking);
    document.getElementById('saveAttendanceBtn').addEventListener('click', saveAttendance);
    document.getElementById('attendanceHistoryGroupFilter').addEventListener('change', () => {
      renderAttendanceSummary();
      renderAttendanceHistory();
    });

    bindProfilePhotoControls();
  }

  function onLoginSubmit(e) {
    e.preventDefault();
    clearLoginErrors();
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;
    let ok = true;
    if (!identifier) { setLoginError('loginIdentifier', 'Please enter your username or email.'); ok = false; }
    if (!password) { setLoginError('loginPassword', 'Please enter your password.'); ok = false; }
    if (!ok) return;

    const result = login(identifier, password);
    if (!result.ok) {
      showLoginAlert(result.message);
      // gentle focus back
      document.getElementById('loginPassword').focus();
      return;
    }
    showToast('Welcome back', `Signed in as ${getCurrentUser().name}.`, 'success');
    showAppShell();
  }

  function togglePasswordVisibility() {
    const input = document.getElementById('loginPassword');
    const btn = document.getElementById('passwordToggle');
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    btn.classList.toggle('is-visible', isHidden);
    btn.setAttribute('aria-pressed', String(isHidden));
    btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
  }

  function setLoginError(fieldId, message) {
    const err = document.getElementById(fieldId + 'Error');
    const input = document.getElementById(fieldId);
    if (err) err.textContent = message;
    if (input) input.classList.toggle('has-error', !!message);
  }
  function clearLoginErrors() {
    ['loginIdentifier', 'loginPassword'].forEach(id => setLoginError(id, ''));
    const alert = document.getElementById('loginAlert');
    alert.className = 'form-alert';
    alert.textContent = '';
  }
  function showLoginAlert(message) {
    const alert = document.getElementById('loginAlert');
    alert.className = 'form-alert error';
    alert.textContent = message;
  }

  // --------------------------------------------------
  // INIT
  // --------------------------------------------------
  function init() {
    loadDB();
    bindEvents();

    // Restore session
    const session = loadSession();
    if (session) {
      currentSession = session;
      const user = getCurrentUser();
      if (user && (user.role === 'superadmin' || user.status === 'active')) {
        showAppShell();
        return;
      }
      clearSession();
    }
    showLoginView();
  }

  // Expose nothing globally (encapsulated)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
