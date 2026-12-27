// Stands in for GNOME's own modules in unit tests, which run without GNOME.
const anything: unknown = new Proxy(() => anything, {get: () => anything});
export default anything;
