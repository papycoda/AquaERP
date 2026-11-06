import { Link } from 'react-router-dom';

const approvals = [
  ['Leave', 'Neha Sharma', 'Annual Leave (2 days)', '20 May 2025', 'Pending'],
  ['Timesheet', 'Rohit Verma', 'Timesheet (12-18 May)', '19 May 2025', 'Pending'],
  ['Leave', 'Arjun Patel', 'Sick Leave (1 day)', '19 May 2025', 'Pending'],
  ['Overtime', 'Priya Singh', 'Overtime (4 hrs)', '18 May 2025', 'Pending']
] as const;

const attendance = [
  ['Engineering', '312', '18', '12', 'On track'],
  ['Product', '198', '9', '6', 'On track'],
  ['Sales', '142', '11', '7', 'On track'],
  ['Operations', '178', '14', '8', 'On track'],
  ['HR', '68', '3', '4', 'On track']
] as const;

const reviews = [
  ['AK', 'Amit Kumar', 'Senior Developer', 'Self Review'],
  ['SI', 'Sneha Iyer', 'Product Manager', 'Manager Review'],
  ['VR', 'Vikram Reddy', 'Sales Manager', 'HR Review'],
  ['MN', 'Meera Nair', 'UI/UX Designer', 'Completed']
] as const;

const workflows = [
  ['attendance', 'Attendance', 'Accurate tracking across locations and schedules.'],
  ['clock', 'Timesheets', 'Capture time, manage hours, and stay compliant.'],
  ['leave', 'Leave', 'Request, track, and approve leave with policy controls.'],
  ['badge', 'HR Administration', 'Manage employee records, policies, and documents.'],
  ['star', 'Performance', 'Run reviews, set goals, and drive accountability.']
] as const;

function LineIcon({ name }: { name: string }) {
  const common = {
    fill: 'none',
    stroke: 'currentColor',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    strokeWidth: 2
  };

  if (name === 'attendance') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="17" rx="2" {...common} />
        <path d="M8 2v4M16 2v4M3 10h18M8.5 15.5l2.2 2.2 4.8-5.2" {...common} />
      </svg>
    );
  }

  if (name === 'clock') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" {...common} />
        <path d="M12 7v6l4 2" {...common} />
      </svg>
    );
  }

  if (name === 'leave') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 11.5 21 3l-6.5 18-3.7-7.8L3 11.5Z" {...common} />
        <path d="m10.8 13.2 4.6-4.6" {...common} />
      </svg>
    );
  }

  if (name === 'badge') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="5" y="4" width="14" height="17" rx="2" {...common} />
        <path d="M9 4V2h6v2M9 17a3 3 0 0 1 6 0M12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" {...common} />
      </svg>
    );
  }

  if (name === 'shield') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3 5 6v5c0 4.5 2.8 8.4 7 10 4.2-1.6 7-5.5 7-10V6l-7-3Z" {...common} />
        <path d="m9 12 2 2 4-4" {...common} />
      </svg>
    );
  }

  if (name === 'users') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="9" cy="9" r="3" {...common} />
        <path d="M3.5 19c.7-2.7 2.6-4 5.5-4s4.8 1.3 5.5 4" {...common} />
        <path d="M16 8a2.5 2.5 0 0 1 0 5M17.5 15c1.8.4 2.9 1.7 3.3 4" {...common} />
      </svg>
    );
  }

  if (name === 'file') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 3h8l4 4v14H6V3Z" {...common} />
        <path d="M14 3v5h5M9 14l2 2 4-4" {...common} />
      </svg>
    );
  }

  if (name === 'home') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m4 11 8-7 8 7" {...common} />
        <path d="M6 10v9h12v-9" {...common} />
      </svg>
    );
  }

  if (name === 'list') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" {...common} />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 2.8 5.8 6.2.9-4.5 4.4 1.1 6.3L12 17.4l-5.6 3 1.1-6.3L3 9.7l6.2-.9L12 3Z" {...common} />
    </svg>
  );
}

function Badge({ children, tone = 'green' }: { children: string; tone?: 'green' | 'blue' | 'purple' | 'orange' }) {
  return <span className={`lp-badge lp-badge-${tone}`}>{children}</span>;
}

export function LandingPage() {
  return (
    <main className="lp-page">
      <style>{landingStyles}</style>
      <Header />
      <section className="lp-hero">
        <div className="lp-copy">
          <h1>Workforce operations, without the drift</h1>
          <p>Attendance, timesheets, leave, HR records, and performance reviews in one role-based workspace.</p>
          <div className="lp-actions">
            <Link className="lp-button lp-primary lp-large" to="/login">
              Open demo
            </Link>
            <a className="lp-button lp-secondary lp-large" href="#product">
              View demo path
            </a>
          </div>
          <div className="lp-trust">
            <div>
              <LineIcon name="shield" />
              <span>Role-based access</span>
            </div>
            <div>
              <LineIcon name="users" />
              <span>Manager approvals</span>
            </div>
            <div>
              <LineIcon name="file" />
              <span>Audit-ready records</span>
            </div>
          </div>
        </div>
        <ProductPanel />
      </section>
      <section id="product" className="lp-workflows">
        <h2>One system. Every workforce workflow.</h2>
        <div className="lp-workflow-grid">
          {workflows.map(([icon, title, description]) => (
            <article key={title} className="lp-workflow-card">
              <LineIcon name={icon} />
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function Header() {
  return (
    <header className="lp-header">
      <Link className="lp-logo" to="/">
        <span className="lp-logo-mark">
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <path d="M24 3C15 13 8 22 8 31.2 8 39 14.2 45 24 45s16-6 16-13.8C40 22 33 13 24 3Z" fill="#0d9488" />
            <path d="M24 8c-5.8 8.8-9.6 15.4-9.6 22 0 5.4 4 9.4 9.6 9.4V8Z" fill="#67e8f9" opacity="0.9" />
            <path d="M24 16c4.3 5.8 7 10.3 7 14.4 0 4-2.8 7-7 7s-7-3-7-7c0-4.1 2.7-8.6 7-14.4Z" fill="#082f49" />
          </svg>
        </span>
        <span className="lp-logo-word">
          Aqua<span>ERP</span>
        </span>
      </Link>
      <nav className="lp-nav" aria-label="Main navigation">
        <a href="#product">Product</a>
        <a href="#product">Demo path</a>
        <a href="#security">Security</a>
        <a href="#pricing">Pricing</a>
      </nav>
      <div className="lp-header-actions">
        <a className="lp-button lp-secondary" href="#product">
          View demo path
        </a>
        <Link className="lp-button lp-primary" to="/login">
          Open demo
        </Link>
      </div>
    </header>
  );
}

function ProductPanel() {
  const sidebarItems = [
    ['Home', 'home'],
    ['Attendance', 'attendance'],
    ['Timesheets', 'clock'],
    ['Leave', 'leave'],
    ['People', 'users'],
    ['HR Admin', 'file'],
    ['Performance', 'star']
  ] as const;

  const metricItems = [
    ['green', 'users', 'Present today', '1,248', 'of 1,560 employees'],
    ['blue', 'attendance', 'On leave', '156', 'of 1,560 employees'],
    ['orange', 'list', 'Pending approvals', '68', 'requests'],
    ['purple', 'star', 'Open reviews', '42', 'in progress']
  ] as const;

  return (
    <div className="lp-product">
      <aside className="lp-sidebar">
        <div className="lp-side-brand">
          <span className="lp-side-drop" />
          <strong>
            Aqua<span>ERP</span>
          </strong>
        </div>
        <nav>
          {sidebarItems.map(([label, icon], index) => (
            <div key={label} className={index === 0 ? 'lp-side-active' : 'lp-side-item'}>
              <span>
                <LineIcon name={icon} />
              </span>
              {label}
            </div>
          ))}
        </nav>
        <div className="lp-collapse">Collapse</div>
      </aside>
      <div className="lp-app">
        <div className="lp-app-head">
          <h2>Operations overview</h2>
          <div className="lp-profile">
            <span className="lp-head-dot" />
            <span className="lp-help">?</span>
            <strong>AM</strong>
            <div>
              <p>Amit Mehta</p>
              <small>HR Manager</small>
            </div>
          </div>
        </div>
        <div className="lp-metrics">
          {metricItems.map(([tone, icon, label, value, detail]) => (
            <div key={label} className="lp-metric">
              <span className={`lp-metric-icon lp-metric-${tone}`}>
                <LineIcon name={icon} />
              </span>
              <div>
                <p>{label}</p>
                <strong>{value}</strong>
                <small>{detail}</small>
              </div>
            </div>
          ))}
        </div>
        <div className="lp-card lp-approval">
          <div className="lp-card-head">
            <h3>Approval queue</h3>
            <a href="#product">View all</a>
          </div>
          <table>
            <thead>
              <tr>
                <th>Type</th>
                <th>Employee</th>
                <th>Request</th>
                <th>Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {approvals.map(([type, employee, request, due, status]) => (
                <tr key={`${employee}-${request}`}>
                  <td>
                    <Badge tone={type === 'Timesheet' ? 'blue' : type === 'Overtime' ? 'purple' : 'green'}>
                      {type}
                    </Badge>
                  </td>
                  <td>{employee}</td>
                  <td>{request}</td>
                  <td>{due}</td>
                  <td>
                    <Badge tone="orange">{status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="lp-bottom">
          <div className="lp-card">
            <div className="lp-card-head">
              <h3>Team attendance</h3>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>On leave</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {attendance.map(([department, present, absent, onLeave, status]) => (
                  <tr key={department}>
                    <td>{department}</td>
                    <td>{present}</td>
                    <td>{absent}</td>
                    <td>{onLeave}</td>
                    <td>
                      <Badge>{status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <a className="lp-link" href="#product">
              View all departments
            </a>
          </div>
          <div className="lp-card">
            <div className="lp-card-head">
              <h3>Performance review status</h3>
            </div>
            <div className="lp-review-list">
              {reviews.map(([initials, name, role, stage], index) => (
                <div key={name} className="lp-review">
                  <span>{initials}</span>
                  <div>
                    <strong>{name}</strong>
                    <small>{role}</small>
                  </div>
                  <Badge tone={index === 1 ? 'orange' : index === 2 ? 'purple' : index === 3 ? 'green' : 'blue'}>
                    {stage}
                  </Badge>
                </div>
              ))}
            </div>
            <a className="lp-link" href="#product">
              View all reviews
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

const landingStyles = `
.lp-page {
  min-height: 100vh;
  background: #fff;
  color: #07172f;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.lp-header {
  height: 96px;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 0 46px;
  border-bottom: 1px solid #eef2f7;
}

.lp-logo {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  color: #07172f;
  font-size: 38px;
  font-weight: 800;
  letter-spacing: -0.04em;
  text-decoration: none;
}

.lp-logo-word span,
.lp-side-brand strong span {
  color: #0e9d9b;
}

.lp-logo-mark {
  width: 46px;
  height: 46px;
}

.lp-logo-word {
  color: #07172f;
}

.lp-nav {
  display: flex;
  gap: 46px;
  margin-left: 74px;
  font-size: 18px;
  font-weight: 500;
}

.lp-nav a,
.lp-card-head a,
.lp-link {
  color: #07172f;
  text-decoration: none;
}

.lp-header-actions,
.lp-actions {
  display: flex;
  gap: 16px;
}

.lp-header-actions {
  margin-left: auto;
}

.lp-button {
  min-height: 54px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  padding: 0 28px;
  font-size: 17px;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}

.lp-primary {
  background: #062554;
  color: #fff;
  border: 1px solid #062554;
  box-shadow: 0 12px 28px rgba(6, 37, 84, 0.18);
}

.lp-secondary {
  background: #fff;
  color: #07172f;
  border: 1px solid #062554;
}

.lp-large {
  min-height: 62px;
  min-width: 210px;
  font-size: 20px;
}

.lp-hero {
  display: grid;
  grid-template-columns: 0.58fr 1fr;
  gap: 48px;
  align-items: start;
  padding: 8px 48px 18px;
}

.lp-copy {
  max-width: 560px;
  padding-top: 48px;
}

.lp-copy h1 {
  margin: 0;
  color: #07172f;
  font-size: 64px;
  line-height: 1.08;
  letter-spacing: -0.055em;
  font-weight: 800;
}

.lp-copy > p {
  margin: 26px 0 30px;
  max-width: 470px;
  color: #3e4c63;
  font-size: 23px;
  line-height: 1.38;
}

.lp-trust {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-top: 52px;
}

.lp-trust div {
  display: flex;
  align-items: center;
  gap: 13px;
  min-height: 52px;
  padding-right: 18px;
  border-right: 1px solid #d9e1ea;
  font-size: 16px;
}

.lp-trust div:nth-child(2),
.lp-trust div:nth-child(3) {
  padding-left: 18px;
}

.lp-trust div:last-child {
  border-right: 0;
}

.lp-trust svg {
  width: 34px;
  height: 34px;
  color: #078b95;
  flex: 0 0 auto;
}

.lp-product {
  display: grid;
  grid-template-columns: 150px minmax(0, 1fr);
  min-height: 0;
  border: 1px solid #b8c3d0;
  border-radius: 8px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 16px 34px rgba(15, 23, 42, 0.15);
}

.lp-sidebar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 20px 10px;
  background: linear-gradient(160deg, #062a57 0%, #04172f 70%);
  color: #fff;
}

.lp-side-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 8px 16px;
  font-size: 18px;
  font-weight: 800;
}

.lp-side-brand strong {
  font-weight: 800;
}

.lp-side-drop {
  width: 14px;
  height: 14px;
  display: inline-block;
  transform: rotate(45deg);
  border-radius: 3px 8px 8px;
  background: #22d3ee;
}

.lp-side-item,
.lp-side-active {
  min-height: 41px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 10px;
  border-radius: 6px;
  font-size: 13px;
}

.lp-side-active {
  background: rgba(30, 94, 168, 0.85);
}

.lp-side-item span,
.lp-side-active span {
  width: 17px;
  height: 17px;
  color: currentColor;
}

.lp-collapse {
  margin: auto 8px 6px;
  color: #dbeafe;
  font-size: 13px;
}

.lp-app {
  min-width: 0;
  padding: 18px 22px 14px;
}

.lp-app-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.lp-app-head h2 {
  margin: 0 0 14px;
  font-size: 21px;
}

.lp-profile {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
}

.lp-profile strong {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #93c5fd;
  border-radius: 50%;
  color: #075985;
}

.lp-profile p {
  margin: 0;
  font-weight: 700;
}

.lp-profile small {
  color: #475569;
}

.lp-head-dot {
  width: 14px;
  height: 14px;
  border: 1px solid #64748b;
  border-radius: 50%;
}

.lp-help {
  color: #64748b;
  font-weight: 700;
}

.lp-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
}

.lp-metric {
  min-height: 74px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px;
  border: 1px solid #dce4ee;
  border-radius: 5px;
  background: #fff;
}

.lp-metric-icon {
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 16px;
}

.lp-metric-icon svg {
  width: 22px;
  height: 22px;
}

.lp-metric-green { background: #e9f9ef; color: #15803d; }
.lp-metric-blue { background: #eff6ff; color: #1d4ed8; }
.lp-metric-orange { background: #fff7ed; color: #ea580c; }
.lp-metric-purple { background: #f5f3ff; color: #6d28d9; }

.lp-metric p,
.lp-metric small {
  display: block;
  margin: 0;
  color: #475569;
  font-size: 11px;
}

.lp-metric strong {
  display: block;
  margin: 2px 0 1px;
  font-size: 20px;
}

.lp-card {
  border: 1px solid #dce4ee;
  border-radius: 5px;
  overflow: hidden;
  background: #fff;
}

.lp-approval {
  margin-top: 10px;
}

.lp-card-head {
  min-height: 34px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid #dce4ee;
}

.lp-card-head h3 {
  margin: 0;
  font-size: 15px;
}

.lp-card-head a,
.lp-link {
  color: #0369a1;
  font-size: 12px;
  font-weight: 600;
}

.lp-card table {
  width: 100%;
  border-collapse: collapse;
  font-size: 10px;
}

.lp-card th {
  padding: 7px 10px;
  background: #f8fafc;
  color: #475569;
  font-size: 9px;
  text-align: left;
  font-weight: 700;
}

.lp-card td {
  padding: 6px 10px;
  border-top: 1px solid #edf2f7;
  color: #07172f;
}

.lp-badge {
  min-height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 7px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 700;
}

.lp-badge-green { background: #dcfce7; color: #166534; }
.lp-badge-blue { background: #dbeafe; color: #1d4ed8; }
.lp-badge-purple { background: #ede9fe; color: #5b21b6; }
.lp-badge-orange { background: #ffedd5; color: #c2410c; }

.lp-bottom {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 10px;
}

.lp-review {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-top: 1px solid #edf2f7;
}

.lp-review > span:first-child {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #e2e8f0;
  color: #334155;
  font-size: 11px;
  font-weight: 800;
}

.lp-review strong,
.lp-review small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lp-review strong {
  font-size: 12px;
}

.lp-review small {
  color: #475569;
  font-size: 10px;
}

.lp-link {
  display: inline-block;
  margin: 8px 12px 10px;
}

.lp-workflows {
  padding: 26px 48px 28px;
  border-top: 1px solid #e2e8f0;
}

.lp-workflows h2 {
  margin: 0 0 30px;
  text-align: center;
  font-size: 30px;
  font-weight: 800;
}

.lp-workflow-grid {
  max-width: 1260px;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  margin: 0 auto;
}

.lp-workflow-card {
  min-height: 140px;
  padding: 0 30px;
  text-align: center;
  border-right: 1px solid #d9e1ea;
}

.lp-workflow-card:last-child {
  border-right: 0;
}

.lp-workflow-card svg {
  width: 50px;
  height: 50px;
  margin: 0 auto 16px;
  color: #078b95;
}

.lp-workflow-card h3 {
  margin: 0 0 9px;
  font-size: 19px;
}

.lp-workflow-card p {
  max-width: 210px;
  margin: 0 auto;
  color: #334155;
  font-size: 15px;
  line-height: 1.45;
}

@media (max-width: 1180px) {
  .lp-hero {
    grid-template-columns: 1fr;
  }

  .lp-copy {
    max-width: 760px;
    padding-top: 0;
  }

  .lp-product {
    max-width: 920px;
  }

  .lp-workflow-grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 28px 0;
  }

  .lp-workflow-card:nth-child(2n) {
    border-right: 0;
  }
}

@media (max-width: 760px) {
  .lp-header {
    height: auto;
    align-items: flex-start;
    gap: 18px;
    padding: 22px;
  }

  .lp-nav,
  .lp-header-actions .lp-secondary,
  .lp-sidebar {
    display: none;
  }

  .lp-logo {
    font-size: 28px;
  }

  .lp-logo-mark {
    width: 34px;
    height: 34px;
  }

  .lp-hero {
    padding: 32px 22px;
    gap: 34px;
  }

  .lp-copy h1 {
    font-size: 42px;
  }

  .lp-copy > p {
    font-size: 18px;
  }

  .lp-actions,
  .lp-trust,
  .lp-metrics,
  .lp-bottom,
  .lp-workflow-grid {
    grid-template-columns: 1fr;
    flex-direction: column;
  }

  .lp-button,
  .lp-large {
    width: 100%;
  }

  .lp-trust div,
  .lp-trust div:nth-child(2),
  .lp-trust div:nth-child(3) {
    border-right: 0;
    padding-left: 0;
  }

  .lp-product {
    display: block;
  }

  .lp-app {
    padding: 16px;
  }

  .lp-card {
    overflow-x: auto;
  }

  .lp-card table {
    min-width: 620px;
  }

  .lp-workflows {
    padding: 32px 22px;
  }

  .lp-workflow-card,
  .lp-workflow-card:nth-child(2n) {
    border-right: 0;
    border-bottom: 1px solid #d9e1ea;
    padding: 0 0 28px;
  }

  .lp-workflow-card:last-child {
    border-bottom: 0;
  }
}
`;
