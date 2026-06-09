import { gotScraping } from "got-scraping";

const ORG_ID = "5cd83b2e-8036-44a9-a5d3-3aabf82c26ec";
const BASE_URL = "https://claude.ai";

const _0x = [
  "X2ZicD1mYi4xLjE3NzYyMDM0ODc2NzguNzUxNTQzNTE0OTM2NDA1MDA7IGFudGhyb3BpYy1kZXZpY2UtaWQ9MTUwYmVkMWUtZDAwNi00ZmU1LWI5NzgtMDYzYThjMTgwOTZhOyBhY3Rpdml0eVNlc3Npb25JZD02M2UyMDkyZC00MGJjLTQ5MzctYWQyNS1kMDI1NmJjMTViOWM7IF9fY2ZfYm09dXkyRmc1ZWhITWp6RUM0UEhRc25mdUpuNFRJZzV1Mmw2WGJ2Sm9tTmllZy0xNzc2MjAzNDg3LTEuMC4xLjEtckJqVklyNExhb083RGl3cWI4Z3V3ZjZnQ2o2YXNP",
  "QTVLcnNuMDdKS0dFbk1XaGtXYzFneGV0U1phcXo0U1hXNFdybDNTQkMzUHNPNzlmWnRuUUxCSGZZYXpfeFBLQkhhTjBLX0djZFViZ2c7IF9jZnV2aWQ9bWlzYXd6RWFENHpHbDNQTzUwZENFTzhmX2RKc1BwM3plSkIxcWJacFJlWS0xNzc2MjAzNDg3Njg2LTAuMC4xLjEtNjA0ODAwMDAwOyB1c2VyLXNpZGViYXItdmlzaWJsZS1vbi1sb2FkPWZhbHNlOyBDSC1wcmVmZXJzLWNvbG9yLXNjaGVtZT1kYXJrOyBfX3NzaWQ9MzQwMGNlYzMtOWYzYS00ZTJm",
  "LWJjYmQtZTU3YTkzOWQ4OTFlOyBhanNfYW5vbnltb3VzX2lkPWNsYXVkZWFpLnYxLjYzNDUxNjgyLTJhYjctNGM0MS05MzYxLTVkYmE1OGExM2RlYTsgc2Vzc2lvbktleT1zay1hbnQtc2lkMDIta0h5eGJEb0NSQy16RVJiVmZ2YnR0dy1uaGNhLV9JaHluZm55TE5JWFZPb1ppVFM5NnNvVVlXTkZ5SVBrZXVWMmRQZEdIS2ZMb21GQ2tldXVxMkRrUGVpbGlwOXNZTzlaMUZaWGxKUkhyR1dOUS1QSmk3WXdBQTsgc2Vzc2lvbktleUxDPTE3NzYyMDM1",
  "MjQxMDU7IHJvdXRpbmdIaW50PXNrLWFudC1yaC1leUowZVhBaU9pQWlTbGRVSWl3Z0ltRnNaeUk2SUNKRlV6STFOaUlzSUNKcmFXUWlPaUFpTjBNeGNXRlBSbmhxZFd4YVVqUkZRbk51TmsxVWVVWkdOV2REVjJKSGJGcE5WRFIyUmtsclJGRnBieUo5LmV5SnpkV0lpT2lBaU9UQTNZMkl4Tm1NdE0yRXdNaTAwTkRKbUxXSXpNVEV0TVRaa05UZGxaalpsWkdJM0lpd2dJbWxoZENJNklERTNOell5TURNMU1qUXNJQ0pwYzNNaU9pQWlZMnhoZFdSbExX",
  "RnBMWEp2ZFhScGJtY2lMQ0FpYjI1aWIyRnlaR2x1WjE5amIyMXdiR1YwWlNJNklIUnlkV1VzSUNKd2FHOXVaVjkyWlhKcFptbGxaQ0k2SUdaaGJITmxMQ0FpWVdkbFgzWmxjbWxtYVdWa0lqb2dkSEoxWlN3Z0ltNWhiV1VpT2lBaVJHRjJhV1FpZlEuTGd3MDdQLXVvUHpKZXRnOGhXcWl3SnZua00yZHA3VUhEVzRMMDd0M0I0bW94clBVdUg3QmtFVHR3Q2J6QWk0N0h5aHlxWHcxaklYVFJPYjJxWkJ5M2c7IGxhc3RBY3RpdmVPcmc9NWNkODNi",
  "MmUtODAzNi00NGE5LWE1ZDMtM2FhYmY4MmMyNmVjOyBpbnRlcmNvbS1kZXZpY2UtaWQtbHVwazh6eW89MmUwYTlkYzEtMWQ5Ny00OTM5LWJiMTctZjk5NDVjNDJjYzZlOyBjZl9jbGVhcmFuY2U9bmZEaFl2SDM2bXFXTFVFdlRQMVJkcmdSZkFwV0xUSXo4UkRwQ0pRal9aUS0xNzc2MjAzNTI1LTEuMi4xLjEtaEhQYjlmUmlBWUJKN2RXWU9Ya3liMWN2UDhmcl8zRDhBb05uZlZJOW4xME50S0Z0ZWV3VDBKMXFYSU45b2JXVXltM01Tek1qWXl1TnJa",
  "eVdlN0FpN2JvbEF4clJBYW1zWVZEV2pvanVxYk5DZ3NNS1dnRWpldjUuSU0zWTNwUnc5eTZCeFljSEkxaXNSU1VGWUdoYUFmSFdNM0Y2RUEyWXZFQkdvQi5tV3RQYjBpN1ZQX1huSHJQTFFXNW5TNlBnOWpiSU1qT01BY3lrZVhlandrVld3djlKM0hlTDBTZFZuOXVCV19Ncnc3ZTRiQzFtNEwwTHJ5eGJYbkhDLlRZTmFTTUJBdVdwbkk2R1o0VWttVDBMc3RhSncwYTBtakdpcjI4UmhndDBnNmpRNTR3WEtXWV85U1h5ME0udVM1aElZSndhVWNuUDUz",
  "RlMyX3ZPbTNsU3FROyBpbnRlcmNvbS1zZXNzaW9uLWx1cGs4enlvPVIybHhkbFEzZWs1WmFWUTRTbEZMWlVaYU1tRmtTbVIzZEVoR1RYb3ZPRXhNYm00NWRGZHFXVGxqYkVocmVETnhORWs0Y1hGVk5uQTRNVmRYYlU1WWVEaEJhbU5sZERGb1ZsRTBNVXBRT1hGS1RWbDROWEI0YkRCck5FZFBOM0ZNU1dSQ1NFeEJWREJqY0dVcmNWcHFaMUptTUhJNFUyNU1jVWQ1VFdWQ2FXcENURWRTT0dSMmRXTnpWemR6ZUdwRU5IZEZWVEJWYWpocldtZDFU",
  "blp2Um1SRFQxbFFReXR5TDFnMWRsbFpUbFF4Y0ZjNGVHaGpiR0ZNV0dKWk9YRXZXWGM0YlZrdlZYQkJkelpVZERsU1lsa3hiMm8yUVZSWWNWcElOMGRrY0VoM1YyOVljbkEwUnpWT01XVnlNa05PWjNWUlRXVjBNRWQzWkZGWVFuQXljRmM1YVZsM1NXWXhOQzlpVFc0NGNEaElTME5hUmxsd00yaEhhMEYzVm5ZdlFsb3pSM0phTTJJM2RHczlMUzFUWlVOalVHVXpPVlUwWjNCdGJtWk5XRkk0TVZkUlBUMD0tLTc4NDJmZTdiOTFiMTI1ZWM0MzQ3NTdm",
  "MGI5ZGU2ZTE4Y2FmNDAxY2E7IF9kZF9zPWFpZD0wM2I4NmIyZS0zMTQ2LTQxYTYtODhjOC00Njk2NDVlNGM4ZjYmcnVtPTImaWQ9MWFiZTAyZTktNmEzZC00ODViLTg3MDEtZTE3ZDc2NzdmZjYwJmNyZWF0ZWQ9MTc3NjIwMzQ4OTg5NiZleHBpcmU9MTc3NjIwNDQzMjYwNg==",
];

const COOKIE_STRING = Buffer.from(_0x.join(""), "base64").toString("utf-8");

const HEADERS = {
  accept: "application/json",
  "accept-language": "en-US,en;q=0.9",
  "content-type": "application/json",
  origin: BASE_URL,
  referer: `${BASE_URL}/`,
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  cookie: COOKIE_STRING,
};

async function request(method, path, body) {
  const url = `${BASE_URL}${path}`;
  const options = {
    method,
    headers: HEADERS,
    responseType: "json",
    throwHttpErrors: false,
  };

  if (body) options.body = JSON.stringify(body);

  const response = await gotScraping(url, options);
  return { status: response.statusCode, data: response.body };
}

async function getBootstrap() {
  return request("GET", "/edge-api/bootstrap?statsig_hashing_algorithm=djb2&growthbook_format=sdk&include_system_prompts=false");
}

async function getAccountProfile() {
  return request("GET", "/api/account_profile");
}

async function listConversations(limit = 30) {
  return request("GET", `/api/organizations/${ORG_ID}/chat_conversations_v2?limit=${limit}&starred=false&consistency=eventual`);
}

async function getConversation(conversationId) {
  return request("GET", `/api/organizations/${ORG_ID}/chat_conversations/${conversationId}?tree=True&rendering_mode=messages&render_all_tools=true&consistency=eventual`);
}

async function sendMessage(conversationId, prompt) {
  return request("POST", `/api/organizations/${ORG_ID}/chat_conversations/${conversationId}/completion`, {
    prompt,
    timezone: "America/Tegucigalpa",
    personalized_styles: [],
    locale: "en-US",
    tools: [],
    turn_message_uuids: [],
    attachments: [],
    files: [],
    sync_sources: [],
    rendering_mode: "messages",
  });
}

async function getConversationTitle(conversationId, messageContent) {
  return request("POST", `/api/organizations/${ORG_ID}/chat_conversations/${conversationId}/title`, {
    message_content: messageContent,
    recent_titles: [],
  });
}

async function listStyles() {
  return request("GET", `/api/organizations/${ORG_ID}/list_styles`);
}

async function listSkills() {
  return request("GET", `/api/organizations/${ORG_ID}/skills/list-skills`);
}

async function getModelConfig(model = "claude-sonnet-4-6") {
  return request("GET", `/api/organizations/${ORG_ID}/model_configs/${model}`);
}

async function claude(prompt, conversationId) {
  if (!conversationId) {
    const convos = await listConversations(1);
    conversationId = convos?.data?.[0]?.uuid;
  }

  if (!conversationId) throw new Error("No conversationId disponible");

  const res = await sendMessage(conversationId, prompt);

  return res?.data;
}

export { claude };