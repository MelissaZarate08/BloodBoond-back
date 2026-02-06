const pool = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const BLOOD_TYPES = require("../utils/bloodTypes");

// ==================== REGISTER ====================
exports.register = async (req, res) => {
  try {
    const { nombre, email, password, telefono } = req.body;

    // Aceptar ambos formatos de tipo de sangre
    const tipo_sangre = req.body.tipo_sangre || req.body.tipoSangre;

    // Validaciones básicas
    if (!nombre || !email || !password || !tipo_sangre || !telefono) {
      return res.status(400).json({
        message: "Faltan campos obligatorios",
      });
    }

    if (!BLOOD_TYPES.includes(tipo_sangre)) {
      return res.status(400).json({
        message: "Tipo de sangre inválido",
      });
    }

    // Verificar si ya existe el email
    const [existing] = await pool.query(
      "SELECT id FROM users WHERE email=?",
      [email]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        message: "El email ya está registrado",
      });
    }

    // Hashear la contraseña
    const hash = await bcrypt.hash(password, 10);

    // Insertar usuario
    const [result] = await pool.query(
      `INSERT INTO users (nombre,email,password,tipo_sangre,telefono)
       VALUES (?,?,?,?,?)`,
      [nombre, email, hash, tipo_sangre, telefono]
    );

    // Obtener usuario recién creado
    const [userRows] = await pool.query(
      "SELECT id, nombre, email, tipo_sangre, telefono FROM users WHERE id=?",
      [result.insertId]
    );

    const user = userRows[0];

    // Crear token JWT
    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET || "secret",
      { expiresIn: "7d" }
    );

    res.status(201).json({
      message: "Usuario creado correctamente",
      token,
      user, // <--- usuario completo
    });
  } catch (error) {
    console.error("REGISTER ERROR:", error);
    res.status(500).json({
      message: "Error interno del servidor",
    });
  }
};

// ==================== LOGIN ====================
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "Email y password son obligatorios",
      });
    }

    // Buscar usuario por email
    const [rows] = await pool.query(
      "SELECT id, nombre, email, password, tipo_sangre, telefono FROM users WHERE email=?",
      [email]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        message: "Usuario no encontrado",
      });
    }

    const user = rows[0];

    // Validar contraseña
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return res.status(401).json({
        message: "Password incorrecto",
      });
    }

    // Crear token JWT
    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET || "secret",
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        tipoSangre: user.tipo_sangre,
        telefono: user.telefono,
      },
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    res.status(500).json({
      message: "Error interno del servidor",
    });
  }
};