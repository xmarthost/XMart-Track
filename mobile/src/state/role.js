// Roles: administrator (server owner), dealer (a manager: can create customer accounts) and customer.
export const isAdmin = (user) => Boolean(user?.administrator);
export const isDealer = (user) => Boolean(user && !user.administrator && Number(user.userLimit || 0) !== 0);
export const isManager = (user) => isAdmin(user) || isDealer(user);
export const roleName = (user) => (isAdmin(user) ? 'Administrator' : isDealer(user) ? 'Dealer' : 'Customer');
