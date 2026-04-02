import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import App from "./App";
import ListdaoSoak from "./pages/ListdaoSoak";
import "./App.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/myDevelopment/listdaoSoak" element={<ListdaoSoak />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);
