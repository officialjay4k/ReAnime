// Minimal stand-ins for the SvelteKit modules a mounted component may import.
// Fixture data lives here, so nothing is read from a database.
export const browser = true;
export const dev = false;
export const building = false;
export const version = 'fixture';
export const invalidateAll = async () => {};
export const invalidate = async () => {};
export const goto = async () => {};
export const beforeNavigate = () => {};
export const afterNavigate = () => {};

export const page = {
        url: new URL('http://localhost/profile'),
        params: {},
        route: { id: '/profile' },
        status: 200,
        error: null,
        data: {
                user: null,
                settings: {}
        }
};
