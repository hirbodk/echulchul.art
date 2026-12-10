import GLightbox from 'glightbox';
import 'glightbox/dist/css/glightbox.min.css';

// Bundled once per page, however many image/gallery blocks use it.
GLightbox({ selector: '.glightbox', touchNavigation: true, loop: true });
