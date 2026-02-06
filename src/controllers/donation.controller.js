const pool = require("../config/db");

exports.createDonation = async (req, res) => {
  try {
    const { requestId, cantidad } = req.body;
    // Si no mandan cantidad, asumimos 1.
    const cantidadAportada = cantidad ? parseInt(cantidad) : 1;
    const userId = req.user.id;

    // 1. Verificamos la solicitud (Request)
    const [requests] = await pool.query(
      "SELECT estado, unidades_requeridas FROM requests WHERE id = ?",
      [requestId]
    );

    if (requests.length === 0) {
      return res.status(404).json({ message: "Solicitud no encontrada" });
    }

    const solicitud = requests[0];

    // Validamos que no esté ya cubierta
    if (solicitud.estado === "Cubierta" || solicitud.unidades_requeridas <= 0) {
      return res.status(400).json({ message: "La solicitud ya está satisfecha" });
    }

    // --- NUEVA RESTRICCIÓN: NO DONAR MÁS DE LO NECESARIO ---
    if (cantidadAportada > solicitud.unidades_requeridas) {
      return res.status(400).json({ 
        message: `No puedes donar ${cantidadAportada} unidades. Solo se requieren ${solicitud.unidades_requeridas}.` 
      });
    }
    // -------------------------------------------------------

    // 2. BUSCAMOS SI YA EXISTE UNA DONACIÓN DE ESTE USUARIO A ESTA SOLICITUD
    const [existingDonation] = await pool.query(
      "SELECT id, cantidad FROM donations WHERE request_id = ? AND user_id = ?",
      [requestId, userId]
    );

    let donationIdResult = 0;
    let messageResult = "";

    if (existingDonation.length > 0) {
      // --- CASO A: YA EXISTE -> ACTUALIZAMOS (SUMAMOS) ---
      const idExistente = existingDonation[0].id;
      const cantidadAnterior = existingDonation[0].cantidad;
      const nuevaCantidadTotal = cantidadAnterior + cantidadAportada;

      await pool.query(
        "UPDATE donations SET cantidad = ? WHERE id = ?",
        [nuevaCantidadTotal, idExistente]
      );

      donationIdResult = idExistente;
      messageResult = "Donación actualizada (cantidad sumada)";

    } else {
      // --- CASO B: NO EXISTE -> CREAMOS (INSERTAMOS) ---
      const [insertResult] = await pool.query(
        `INSERT INTO donations (request_id, user_id, estado, cantidad)
         VALUES (?, ?, 'Pendiente', ?)`,
        [requestId, userId, cantidadAportada]
      );

      donationIdResult = insertResult.insertId;
      messageResult = "Donación registrada exitosamente";
    }

    // 3. ACTUALIZACIÓN AUTOMÁTICA DE LA SOLICITUD (REQUEST)
    // Restamos lo que el usuario acaba de aportar
    await pool.query(
      `UPDATE requests 
       SET unidades_requeridas = unidades_requeridas - ?,
           estado = CASE WHEN (unidades_requeridas - ?) <= 0 THEN 'Cubierta' ELSE estado END
       WHERE id = ?`,
      [cantidadAportada, cantidadAportada, requestId]
    );

    res.status(201).json({
      message: messageResult,
      donationId: donationIdResult,
      addedAmount: cantidadAportada
    });

  } catch (error) {
    console.error("Error en createDonation:", error);
    res.status(500).json({ message: "Error interno al procesar la donación" });
  }
};

// --- OBTENER TODAS LAS DONACIONES ---
exports.getAllDonations = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.id,
             d.estado,
             d.cantidad, 
             d.created_at AS createdAt,
             u.nombre AS donanteNombre,
             r.paciente_nombre AS pacienteNombre,
             r.tipo_sangre AS tipoSangre,
             r.id AS requestId
      FROM donations d
      JOIN users u ON d.user_id = u.id
      JOIN requests r ON d.request_id = r.id
      ORDER BY d.created_at DESC
    `);

    res.json(rows);
  } catch (error) {
    console.error("Error en getAllDonations:", error);
    res.status(500).json({ message: "Error al obtener lista de donaciones" });
  }
};

// --- OBTENER POR ID ---
exports.getDonationById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await pool.query(
      `SELECT id, request_id AS requestId, user_id AS userId, estado, cantidad 
       FROM donations WHERE id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Donación no encontrada" });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al obtener donación" });
  }
};

// --- ACTUALIZAR DONACIÓN (MAGIA AQUÍ) ---
exports.updateDonation = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado, cantidad } = req.body; // Cantidad NUEVA

    // 1. Primero obtenemos la donación VIEJA para saber cuánto tenía antes
    const [oldDonationRows] = await pool.query(
        "SELECT request_id, cantidad FROM donations WHERE id = ?", 
        [id]
    );

    if (oldDonationRows.length === 0) {
        return res.status(404).json({ message: "Donación no encontrada" });
    }

    const oldData = oldDonationRows[0];
    const requestId = oldData.request_id;
    const cantidadVieja = oldData.cantidad || 1;
    const cantidadNueva = cantidad ? parseInt(cantidad) : cantidadVieja;

    // 2. Actualizamos la Donación
    await pool.query(
      "UPDATE donations SET estado = ?, cantidad = ? WHERE id = ?",
      [estado, cantidadNueva, id]
    );

    // 3. LÓGICA DE RE-CALCULO EN LA SOLICITUD
    // Si la cantidad cambió, ajustamos la solicitud.
    // Fórmula: Unidades = Unidades + (Lo que devolvemos) - (Lo nuevo que sacamos)
    if (cantidadNueva !== cantidadVieja) {
        await pool.query(
            `UPDATE requests 
             SET unidades_requeridas = unidades_requeridas + ? - ?,
                 estado = CASE WHEN (unidades_requeridas + ? - ?) <= 0 THEN 'Cubierta' ELSE 'Abierta' END
             WHERE id = ?`,
            [cantidadVieja, cantidadNueva, cantidadVieja, cantidadNueva, requestId]
        );
    }

    res.json({ message: "Donación actualizada y stock reajustado" });

  } catch (error) {
    console.error("Error en updateDonation:", error);
    res.status(500).json({ message: "Error al actualizar donación" });
  }
};

// --- ELIMINAR DONACIÓN ---
exports.deleteDonation = async (req, res) => {
  try {
    const { id } = req.params;

    // 1. Antes de borrar, vemos cuánto valía para devolvérselo a la solicitud
    const [oldDonationRows] = await pool.query(
        "SELECT request_id, cantidad FROM donations WHERE id = ?", 
        [id]
    );

    if (oldDonationRows.length === 0) {
        return res.status(404).json({ message: "Donación no encontrada" });
    }

    const requestId = oldDonationRows[0].request_id;
    const cantidadDevolver = oldDonationRows[0].cantidad || 1;

    // 2. Borramos la donación
    await pool.query("DELETE FROM donations WHERE id = ?", [id]);

    // 3. Devolvemos las unidades a la solicitud (Sumamos)
    await pool.query(
        `UPDATE requests 
         SET unidades_requeridas = unidades_requeridas + ?,
             estado = 'Abierta' -- Si se borra una donación, seguramente vuelve a estar abierta
         WHERE id = ?`,
        [cantidadDevolver, requestId]
    );

    res.json({ message: "Donación eliminada y unidades restauradas" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Error al eliminar donación" });
  }
};