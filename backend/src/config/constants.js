const ROLES = {
  SUPER_ADMIN: 'super_admin',
  PROJECT_MANAGER: 'project_manager',
  TEAM_LEAD: 'team_lead',
  TEAM_MEMBER: 'team_member',
  CLIENT: 'client',
};

const ROLE_LABELS = {
  [ROLES.SUPER_ADMIN]: 'Super Admin',
  [ROLES.PROJECT_MANAGER]: 'Project Manager',
  [ROLES.TEAM_LEAD]: 'Team Lead',
  [ROLES.TEAM_MEMBER]: 'Developer / Designer / Artist',
  [ROLES.CLIENT]: 'Client / Reviewer',
};

const PROJECT_CATEGORIES = [
  '3D Modelling',
  'Animation',
  'Video Production',
  'Game Development',
  'UI/UX Design',
  'Software Development',
  'Immersive Technology',
];

const PROJECT_STATUSES = [
  'Planning',
  'Active',
  'On Hold',
  'In Review',
  'Completed',
  'Cancelled',
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const TASK_STATUSES = [
  'Backlog',
  'To Do',
  'In Progress',
  'Review',
  'Changes Requested',
  'Completed',
  'Blocked',
];

const DELIVERABLE_STATUSES = [
  'Submitted',
  'In Review',
  'Changes Requested',
  'Team Lead Approved',
  'Final Approved',
  'Rejected',
];

const ALLOWED_FILE_EXTENSIONS = {
  image: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.tiff', '.exr'],
  video: ['.mp4', '.mov', '.webm', '.avi', '.mkv'],
  pdf: ['.pdf'],
  model3d: ['.obj', '.fbx', '.glb', '.gltf', '.blend', '.stl', '.dae', '.usd', '.usdz'],
  archive: ['.zip', '.rar', '.7z', '.tar', '.gz'],
  design: ['.fig', '.psd', '.ai', '.xd', '.sketch', '.indd', '.afdesign'],
};

const ALL_ALLOWED_EXTENSIONS = Object.values(ALLOWED_FILE_EXTENSIONS).flat();

module.exports = {
  ROLES,
  ROLE_LABELS,
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  PRIORITIES,
  TASK_STATUSES,
  DELIVERABLE_STATUSES,
  ALLOWED_FILE_EXTENSIONS,
  ALL_ALLOWED_EXTENSIONS,
};
