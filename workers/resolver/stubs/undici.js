// Workers ship fetch; undici's dispatchers are Node-only.
export const buildConnector = () => {
throw new Error('undici connectors are not available on this runtime');
};
export const Agent = undefined;
export const ProxyAgent = undefined;
export const Dispatcher = undefined;
export const setGlobalDispatcher = () => {
throw new Error('undici dispatchers are not available on this runtime');
};
