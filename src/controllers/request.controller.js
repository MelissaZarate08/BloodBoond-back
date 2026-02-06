const pool = require("../config/db");

exports.createRequest = async (req, res) => {
  try {
    // Cambiado a camelCase para coincidir con el envío desde Android
    const {
      pacienteNombre,
      tipoSangre,
      hospitalUbicacion,
      unidadesRequeridas
    } = req.body;

    const [result] = await pool.query(
      `INSERT INTO requests
      (paciente_nombre, tipo_sangre, hospital_ubicacion, unidades_requeridas, estado, creado_por)
      VALUES (?, ?, ?, ?, 'Abierta', ?)`,
      [
        pacienteNombre,
        tipoSangre,
        hospitalUbicacion,
        unidadesRequeridas,
        req.user.id
      ]
    );

    res.status(201).json({
      message: "Solicitud creada",
      requestId: result.insertId // Ajustado a camelCase
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al crear solicitud" });
  }
};

exports.getAllRequests = async (req, res) => {
  try {
    // Usamos ALIAS para que el JSON de salida coincida con Kotlin
    const [rows] = await pool.query(
      `SELECT 
        id, 
        paciente_nombre AS pacienteNombre, 
        tipo_sangre AS tipoSangre, 
        hospital_ubicacion AS hospitalUbicacion, 
        unidades_requeridas AS unidadesRequeridas, 
        estado, 
        creado_por AS creadoPor 
      FROM requests`
    );
    res.json(rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al obtener solicitudes" });
  }
};

exports.getRequestById = async (req, res) => {
  try {
    const { id } = req.params;

    // Usamos ALIAS aquí también
    const [rows] = await pool.query(
      `SELECT 
        id, 
        paciente_nombre AS pacienteNombre, 
        tipo_sangre AS tipoSangre, 
        hospital_ubicacion AS hospitalUbicacion, 
        unidades_requeridas AS unidadesRequeridas, 
        estado, 
        creado_por AS creadoPor 
      FROM requests WHERE id=?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Solicitud no encontrada" });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al obtener solicitud" });
  }
};

exports.updateRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      pacienteNombre,
      tipoSangre,
      hospitalUbicacion,
      unidadesRequeridas,
      estado
    } = req.body;

    const [result] = await pool.query(
      `UPDATE requests SET
        paciente_nombre = COALESCE(?, paciente_nombre),
        tipo_sangre = COALESCE(?, tipo_sangre),
        hospital_ubicacion = COALESCE(?, hospital_ubicacion),
        unidades_requeridas = COALESCE(?, unidades_requeridas),
        estado = COALESCE(?, estado)
       WHERE id = ?`,
      [pacienteNombre, tipoSangre, hospitalUbicacion, unidadesRequeridas, estado, id]
    );

    if (result.affectedRows === 0) {
      // CORRECCIÓN: Agregamos success: false
      return res.status(404).json({ success: false, message: "Solicitud no encontrada" });
    }

    // --- CORRECCIÓN AQUÍ ---
    // Agregamos success: true para que Retrofit en Android lo mapee correctamente
    res.json({ 
      success: true, 
      message: "Solicitud actualizada correctamente" 
    });

  } catch (error) {
    console.error(error);
    // CORRECCIÓN: Agregamos success: false
    res.status(500).json({ success: false, message: "Error al actualizar solicitud" });
  }
};

exports.deleteRequest = async (req, res) => {
  try {
    const { id } = req.params;

    const [result] = await pool.query(
      "DELETE FROM requests WHERE id=?",
      [id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Solicitud no encontrada" });
    }

    res.json({ message: "Solicitud eliminada" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al eliminar solicitud" });
  }
};