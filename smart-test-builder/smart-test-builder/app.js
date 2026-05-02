dentro de app.js, pega esto:                                                                                                               const express = require("express");
const axios = require("axios");

const app = express();
app.use(express.json());

const PORT = 4000;
const MODEL = "qwen2.5:1.5b";

// Lista de lenguajes válidos
const LANGS = ["Python", "JavaScript", "Java"];

// Crear objeto inmutable (DOP)
function buildRequest(data) {
  return Object.freeze({
    lang: (data.lenguaje || "").trim(),
    source: (data.codigo || "").trim()
  });
}

// Validar entrada
function checkInput(reqData) {
  if (!reqData.lang || !reqData.source) {
    return "Datos incompletos";
  }

  if (!LANGS.includes(reqData.lang)) {
    return "Lenguaje no soportado";
  }

  if (reqData.source.length < 10) {
    return "Código demasiado corto";
  }

  return null;
}

// Crear prompt distinto
function createPrompt(reqData) {
  return `
Actúa como un generador de pruebas unitarias.

Objetivo:
Crear pruebas para la función proporcionada.

Restricciones:
- Solo devolver código.
- No explicar nada.
- No usar markdown.
- Generar pruebas reales.

Lenguaje: ${reqData.lang}

Función:
${reqData.source}
`;
}

// Validar salida
function checkOutput(output) {
  if (!output || output.length < 30) {
    return "Salida inválida";
  }

  if (output.includes("```") || output.toLowerCase().includes("explicación")) {
    return "Formato incorrecto";
  }

  return null;
}

// Endpoint diferente
app.post("/api/build-test", async (req, res) => {
  const start = Date.now();
  let langLog = "N/A";

  try {
    const requestData = buildRequest(req.body);
    langLog = requestData.lang;

    const error = checkInput(requestData);

    if (error) {
      console.log(`${Date.now()} | ${langLog} | 0ms | FAIL`);
      return res.status(400).json({ error });
    }

    const prompt = createPrompt(requestData);

    const response = await axios.post(
      "http://localhost:11434/api/generate",
      {
        model: MODEL,
        prompt,
        stream: false,
        options: {
          temperature: 0.2,
          num_predict: 1000
        }
      },
      { timeout: 120000 }
    );

    const result = response.data.response.trim();

    const outputError = checkOutput(result);

    if (outputError) {
      console.log(`${Date.now()} | ${langLog} | ${Date.now() - start}ms | FAIL`);
      return res.status(500).json({
        error: outputError,
        raw: result
      });
    }

    console.log(`${Date.now()} | ${langLog} | ${Date.now() - start}ms | OK`);

    res.json({
      lenguaje: requestData.lang,
      test: result
    });

  } catch (err) {
    console.log(`${Date.now()} | ${langLog} | ${Date.now() - start}ms | FAIL`);

    res.status(500).json({
      error: "Motor IA no disponible",
      detalle: err.message
    });
  }
});

// Ruta base
app.get("/", (req, res) => {
  res.send("Smart Test Builder activo");
});

app.listen(PORT, () => {
  console.log(`Servidor en http://localhost:${PORT}`);
});