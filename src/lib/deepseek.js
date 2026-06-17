
// deepseek-scraper.js
const axios = require("axios");
const cheerio = require("cheerio");
const { wrapper } = require("axios-cookiejar-support");
const { CookieJar } = require("tough-cookie");

const randomIP = () => Array.from({ length: 4 }, () => Math.floor(Math.random() * 256)).join(".");

const jar = new CookieJar();

const client = wrapper(axios.create({
  jar,
  withCredentials: true,
  timeout: 30000,
  headers: {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "es-ES,es;q=0.9",
    "Origin": "https://deep-seek.ai",
    "Referer": "https://deep-seek.ai/",
    "X-Forwarded-For": randomIP(),
    "X-Real-IP": randomIP(),
    "Client-IP": randomIP()
  }
}));

// ==================== FUNCIÓN PRINCIPAL ====================
async function Deepseek(prompt) {
  try {
    console.log(`[*] Obteniendo CSRF token...`);
    const landing = await client.get("https://deep-seek.ai/");
    const $ = cheerio.load(landing.data);

    const csrfToken = 
      $('meta[name="csrf-token"]').attr("content") ||
      $('input[name="_token"]').attr("value");

    if (!csrfToken) {
      return {
        status: false,
        prompt,
        result: null,
        error: "No se encontró token CSRF"
      };
    }

    console.log(`[+] CSRF Token obtenido`);

    // ==================== SUBMIT PROMPT ====================
    console.log(`[*] Enviando prompt...`);
    const submitResponse = await client.post(
      "https://deep-seek.ai/api/chat",
      { message: prompt },
      {
        headers: {
          "X-CSRF-Token": csrfToken,
          "Content-Type": "application/json"
        }
      }
    );

    if (!submitResponse.data?.id) {
      return {
        status: false,
        prompt,
        result: null,
        error: "Respuesta inválida del servidor"
      };
    }

    const jobId = submitResponse.data.id;
    console.log(`[+] Job ID: ${jobId}`);

    // ==================== POLLING ====================
    console.log(`[*] Esperando respuesta...`);
    let result = "";
    let attempts = 0;
    const maxAttempts = 60;

    while (attempts < maxAttempts) {
      try {
        const pollResponse = await client.get(
          `https://deep-seek.ai/api/chat/${jobId}`,
          {
            headers: {
              "X-CSRF-Token": csrfToken
            }
          }
        );

        if (pollResponse.data?.status === "completed") {
          result = pollResponse.data.result || "";
          console.log(`[+] Respuesta completada`);
          break;
        }

        if (pollResponse.data?.status === "failed") {
          return {
            status: false,
            prompt,
            result: null,
            error: pollResponse.data.error || "Error en el procesamiento"
          };
        }

        console.log(`[*] Intento ${attempts + 1}/${maxAttempts}...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
        attempts++;

      } catch (pollErr) {
        console.error(`[!] Error en polling:`, pollErr.message);
        attempts++;
      }
    }

    if (attempts >= maxAttempts) {
      return {
        status: false,
        prompt,
        result: null,
        error: "Timeout: respuesta tardó demasiado"
      };
    }

    return {
      status: true,
      prompt,
      result: result.trim()
    };

  } catch (err) {
    // ✅ MANEJO DE ERROR SIN CIRCULAR
    const errorMessage = err.response?.data?.message || 
                        err.message || 
                        "Error desconocido";

    return {
      status: false,
      prompt,
      result: null,
      error: errorMessage
    };
  }
}

// ==================== EXPORTAR ====================
module.exports = Deepseek;