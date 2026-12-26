// Opens a window until it is killed. With "fullscreen" as argument it covers the screen.
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const app = new Gtk.Application();
app.connect('activate', () => {
    const window = new Gtk.ApplicationWindow({
        application: app, default_width: 700, default_height: 400, child: new Gtk.TextView(),
    });
    if (System.programArgs.includes('fullscreen'))
        window.fullscreen();
    window.present();
});
app.run([]);
