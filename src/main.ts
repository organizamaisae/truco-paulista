import './style.css';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { TrucoApp } from './ui/app';

const root = document.getElementById('app');
if (!root) {
  throw new Error('Elemento #app não encontrado no index.html');
}

const app = new TrucoApp(root);

// Botão físico "voltar" do Android
if (Capacitor.isNativePlatform()) {
  void CapApp.addListener('backButton', () => {
    if (app.handleBack()) return;
    void CapApp.exitApp();
  });
}

// Evita menus de contexto em toque longo (mobile)
document.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
});