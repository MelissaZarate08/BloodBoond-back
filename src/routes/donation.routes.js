const router = require("express").Router();
const ctrl = require("../controllers/donation.controller");
const auth = require("../middleware/auth.middleware");

router.post("/", auth, ctrl.createDonation);

router.get("/", auth, ctrl.getAllDonations);

router.get("/:id", auth, ctrl.getDonationById);

router.put("/:id", auth, ctrl.updateDonation);

router.delete("/:id", auth, ctrl.deleteDonation);

module.exports = router;