// v54 (engineering audit, 18 Dec 2026): a display name is shown inside other people's pages (Compare, Trade corner, Battle,
// Accounts), so it may never carry HTML. NAME_OK is the rule for a new name (join and Accounts → Add); cleanName is applied to
// every name read back from the users table, so a name stored before this rule can't reach a page with markup in it either.
export const NAME_BAD = /[<>"'`&\\\u0000-\u001f\u007f]/g;
export const NAME_OK = n => typeof n === 'string' && n.trim().length >= 2 && n.trim().length <= 24 && !/[<>"'`&\\\u0000-\u001f\u007f]/.test(n);
export const cleanName = n => String(n == null ? '' : n).replace(NAME_BAD, '').trim().slice(0, 24) || '?';
