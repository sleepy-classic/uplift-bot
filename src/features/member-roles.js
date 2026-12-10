// The five self-assign roles of /roles. The bot creates what is missing the
// first time the panel is used, so the setup stays idempotent and small.

export const SELF_ROLES = [
  { key: 'ping', name: 'Ping me', color: 0x99aab5 },
  { key: 'owner', name: 'Site owner', color: 0xc08a2e },
  { key: 'designer', name: 'Designer', color: 0xb04a3f },
  { key: 'developer', name: 'Developer', color: 0x4f8a5b },
  { key: 'looking', name: 'Just looking', color: 0x82622a },
];

export function selfRole(key) {
  return SELF_ROLES.find((role) => role.key === String(key)) ?? null;
}

function findByName(guild, name) {
  const wanted = String(name).toLowerCase();
  for (const role of guild?.roles?.cache?.values?.() ?? []) {
    if (String(role?.name ?? '').toLowerCase() === wanted) return role;
  }
  return null;
}

// Creates the role when it is missing. Returns the role, or null on failure.
export async function ensureSelfRole(guild, key) {
  const definition = selfRole(key);
  if (!definition) return null;
  const existing = findByName(guild, definition.name);
  if (existing) return existing;
  try {
    return await guild.roles.create({
      name: definition.name,
      colors: { primaryColor: definition.color },
      mentionable: false,
      hoist: false,
      reason: 'Uplift self roles',
    });
  } catch {
    return null;
  }
}

export async function ensureSelfRoles(guild) {
  const roles = new Map();
  for (const definition of SELF_ROLES) {
    const role = await ensureSelfRole(guild, definition.key);
    if (role) roles.set(definition.key, role);
  }
  return roles;
}

// Adds the role when the member has it not, removes it when they have it.
export async function toggleSelfRole(guild, member, key) {
  const role = await ensureSelfRole(guild, key);
  if (!role) return { ok: false, added: false, role: null };
  const has = member.roles?.cache?.has?.(role.id) ?? false;
  try {
    if (has) await member.roles.remove(role, 'Uplift self roles');
    else await member.roles.add(role, 'Uplift self roles');
  } catch {
    return { ok: false, added: has, role };
  }
  return { ok: true, added: !has, role };
}

// What the member picked, in words: for the answer card.
export function pickedList(keys) {
  return SELF_ROLES.filter((role) => keys.includes(role.key));
}
