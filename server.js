require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("API BloodBond funcionando");
});

app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/requests", require("./src/routes/request.routes"));
app.use("/api/donations", require("./src/routes/donation.routes"));


app.use((err, req, res, next) => {
  console.error("GLOBAL ERROR:", err);
  res.status(500).json({
    message: "Error interno global"
  });
});

app.listen(3000, "0.0.0.0", () => 
  console.log("Server running on port 3000")
);
