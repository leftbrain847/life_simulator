// Careers: 10 tracks x 10 levels. Each level has a title, hourly pay, a schedule and what it takes to reach it.
// Days are weekday indices (0 = Monday). Pay is dollars per hour. Requirements are for promotion INTO that level:
// skills { skill: level } and friends (count of friends outside the household, friendship >= friend threshold).
// workNeeds: per hour at work, ON TOP of the engine's workNeedsPerHour (hunger -4.2, energy -4.6, hygiene -2.6, fun -2.6
// ...). Kept small: a full shift of a hard job should send them home tired and wanting a shower, with an evening left
// (not at the 12% floor, which sends them straight to bed dirty and wakes them at 6 with no time to wash before the carpool).

const WEEK = [0, 1, 2, 3, 4];
const TUE_SAT = [1, 2, 3, 4, 5];
const WED_SUN = [2, 3, 4, 5, 6];

// requirement ladders shared by tracks (index = level - 1)
const MAIN = [0, 1, 2, 2, 3, 4, 5, 6, 7, 8];
const SIDE = [0, 0, 0, 1, 2, 2, 3, 4, 5, 6];
const FRIENDS = [0, 0, 1, 1, 2, 3, 4, 5, 6, 8];

function track(id, label, desc, titles, { main, side, pay1, payGrowth = 1.31, days = WEEK, start, hours, lateStart, lateHours, needs }) {
  const levels = titles.map((title, i) => {
    const late = i >= 5 && lateStart != null;
    return {
      level: i + 1,
      title,
      pay: Math.round(pay1 * Math.pow(payGrowth, i)),
      days,
      start: late ? lateStart : start,
      hours: late ? (lateHours ?? hours) : hours,
      needs: { skills: { [main]: MAIN[i], ...(SIDE[i] ? { [side]: SIDE[i] } : {}) }, friends: FRIENDS[i] },
    };
  });
  return { id, label, desc, main, side, levels, workNeeds: needs || {} };
}

export const CAREERS = {
  business: track('business', 'Business', 'From the mail room to the corner office.', [
    'Mail Room Clerk', 'Office Assistant', 'Junior Analyst', 'Account Manager', 'Team Lead',
    'Regional Manager', 'Director', 'Vice President', 'Chief Operating Officer', 'Chief Executive',
  ], { main: 'charisma', side: 'logic', pay1: 15, start: 9, hours: 8, lateStart: 9, lateHours: 7 }),

  tech: track('tech', 'Technology', 'Build the things everyone uses.', [
    'Help Desk Tech', 'QA Tester', 'Junior Developer', 'Developer', 'Senior Developer',
    'Tech Lead', 'Software Architect', 'Engineering Manager', 'VP of Engineering', 'Startup Founder',
  ], { main: 'logic', side: 'creativity', pay1: 16, start: 10, hours: 8, lateStart: 11, lateHours: 7, needs: { fun: -2 } }),

  culinary: track('culinary', 'Culinary', 'Make food people remember.', [
    'Dishwasher', 'Prep Cook', 'Line Cook', 'Sous Chef', 'Pastry Chef',
    'Head Chef', 'Executive Chef', 'Restaurateur', 'Celebrity Chef', 'Culinary Legend',
  ], { main: 'cooking', side: 'creativity', pay1: 13, days: TUE_SAT, start: 15, hours: 7, needs: { hunger: -1, hygiene: -2 } }),

  medicine: track('medicine', 'Medicine', 'Care for a whole town.', [
    'Orderly', 'Medical Assistant', 'Paramedic', 'Nurse', 'Resident',
    'General Practitioner', 'Specialist', 'Surgeon', 'Chief of Surgery', 'Hospital Director',
  ], { main: 'logic', side: 'body', pay1: 15, start: 7, hours: 9, lateStart: 8, lateHours: 8, needs: { energy: -2.5 } }),

  science: track('science', 'Science', 'Ask big questions, run careful tests.', [
    'Lab Assistant', 'Field Technician', 'Research Assistant', 'Lab Technician', 'Researcher',
    'Senior Researcher', 'Principal Scientist', 'Lab Director', 'Institute Fellow', 'Celebrated Scientist',
  ], { main: 'logic', side: 'mechanical', pay1: 14, start: 9, hours: 8, lateStart: 10, lateHours: 7 }),

  law: track('law', 'Law and Order', 'Keep the neighborhood safe and fair.', [
    'Security Guard', 'Patrol Officer', 'Desk Sergeant', 'Detective', 'Lieutenant',
    'Captain', 'Prosecutor', 'Judge', 'Chief Justice', 'Attorney General',
  ], { main: 'body', side: 'charisma', pay1: 15, start: 8, hours: 8, needs: { energy: -2, hygiene: -1.5 } }),

  arts: track('arts', 'Visual Arts', 'Paint the town in every colour.', [
    'Gallery Attendant', 'Sketch Artist', 'Illustrator', 'Muralist', 'Exhibiting Artist',
    'Gallery Painter', 'Acclaimed Painter', 'Art Director', 'Museum Curator', 'Master Artist',
  ], { main: 'creativity', side: 'charisma', pay1: 12, payGrowth: 1.34, days: TUE_SAT, start: 11, hours: 7, needs: { fun: 2 } }),

  athletics: track('athletics', 'Athletics', 'Faster, stronger, every day.', [
    'Team Mascot', 'Water Carrier', 'Bench Warmer', 'Rookie', 'Starter',
    'All-Star', 'Team Captain', 'League MVP', 'Hall of Famer', 'Sports Icon',
  ], { main: 'body', side: 'charisma', pay1: 13, payGrowth: 1.33, days: WED_SUN, start: 10, hours: 7, needs: { energy: -3, hygiene: -3, fun: 2 } }),

  politics: track('politics', 'Politics', 'Shake hands, kiss babies, change things.', [
    'Campaign Volunteer', 'Intern', 'Aide', 'City Council Member', 'Deputy Mayor',
    'Mayor', 'State Representative', 'Governor', 'Senator', 'Head of State',
  ], { main: 'charisma', side: 'logic', pay1: 14, start: 9, hours: 8, needs: { social: 3 } }),

  music: track('music', 'Music', 'From open mic to sold-out shows.', [
    'Roadie', 'Street Busker', 'Session Player', 'Backup Singer', 'Band Member',
    'Opening Act', 'Headliner', 'Recording Artist', 'Chart Topper', 'Living Legend',
  ], { main: 'creativity', side: 'charisma', pay1: 12, payGrowth: 1.34, days: WED_SUN, start: 17, hours: 6, needs: { fun: 3, energy: -2.5 } }),
};

export const CAREER_IDS = Object.keys(CAREERS);
export const careerLevel = (id, level) => CAREERS[id]?.levels[Math.max(0, Math.min(9, level - 1))] || null;
