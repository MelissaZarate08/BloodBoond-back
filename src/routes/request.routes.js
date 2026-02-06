const router = require("express").Router();
const ctrl = require("../controllers/request.controller");
const auth = require("../middleware/auth.middleware");

router.post("/", auth, ctrl.createRequest);

router.get("/", auth, ctrl.getAllRequests);

router.get("/:id", auth, ctrl.getRequestById);

router.put("/:id", auth, ctrl.updateRequest);

router.delete("/:id", auth, ctrl.deleteRequest);

module.exports = router;