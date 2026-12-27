/** The address people paste to connect an assistant to Riftn. */
export const MCP_URL = 'https://riftn.com/mcp';

/** The Riftn listing in ChatGPT, which installs it and starts the sign-in. */
export const CHATGPT_APP_URL = 'https://chatgpt.com/apps#settings/Connectors?connector=asdk_app_6a4962fb2cdc8191afcda7ca74b6082c';

/** Opens Claude with Riftn filled in, ready to add. */
export const ADD_TO_CLAUDE = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Riftn&connectorUrl=${encodeURIComponent(MCP_URL)}`;
/** The same for the code editors that can add a server from a link. */
export const ADD_TO_CURSOR = `cursor://anysphere.cursor-deeplink/mcp/install?name=riftn&config=${encodeURIComponent(btoa(JSON.stringify({ url: MCP_URL })))}`;
export const ADD_TO_VSCODE = `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: 'riftn', type: 'http', url: MCP_URL }))}`;
