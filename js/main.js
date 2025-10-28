import * as THREE from 'three';
import Stats from 'three/addons/libs/stats.module.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { AnaglyphEffect } from 'three/addons/effects/AnaglyphEffect.js';

let camera, scene, renderer, stats, object, loader, controls;
let mixer, activeAction;
let effect;
const clock = new THREE.Clock();

const canvasContainer = document.getElementById('canvas-container');
const guiContainer = document.getElementById('gui-container');
const statsContainer = document.getElementById('stats-container');

const animationsToLoad = {
    '1': 'Catwalk Walk',
    '2': 'Capoeira',
    '3': 'Stepping Backward',
    '4': 'Jab Cross',
    '5': 'Jumping Down',
    '6': 'Brutal Assassination'
};

const loadedClips = {};

let params;
let guiControl;

if (canvasContainer && guiContainer && statsContainer) {
    init();
} else {
    console.error('Error: No se encontraron los contenedores HTML (canvas-container, gui-container, stats-container).');
}

function init() {
    
    const width = canvasContainer.clientWidth;
    const height = canvasContainer.clientHeight;
    
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 20);
    // --- CAMBIO: Acercar la cámara ligeramente ---
    camera.position.set(0.5, 1.8, 2.5); // Ligeramente más cerca y ajustada en Y
    // --- FIN CAMBIO ---

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa0a0a0);
    scene.fog = new THREE.Fog(0xa0a0a0, 2, 10);

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 3);
    hemiLight.position.set(0, 2, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 3);
    dirLight.position.set(0, 2, 1);
    dirLight.castShadow = true;
    scene.add(dirLight);

    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.MeshPhongMaterial({ color: 0x999999, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);

    const grid = new THREE.GridHelper(20, 20, 0x000000, 0x000000);
    grid.material.opacity = 0.2;
    grid.material.transparent = true;
    scene.add(grid);

    loader = new FBXLoader();

    loader.load('models/Erika Archer.fbx',
        (group) => {
            object = group;
            object.scale.set(0.01, 0.01, 0.01);
            scene.add(object);

            mixer = new THREE.AnimationMixer(object);

            Object.values(animationsToLoad).forEach((name) => {
                loader.load('models/' + name + '.fbx', (anim) => {
                    if (anim.animations.length > 0) {
                        const clip = anim.animations[0];
                        const fixedTracks = [];
                        clip.tracks.forEach(track => {
                            const newTrack = track.clone();
                            const parts = newTrack.name.split('.');
                            const boneName = parts[0];
                            const property = parts[1];
                            const fixedBoneName = boneName.replace(/_/g, ':');
                            newTrack.name = fixedBoneName + '.' + property;
                            fixedTracks.push(newTrack);
                        });
                        
                        const fixedClip = new THREE.AnimationClip(clip.name, clip.duration, fixedTracks);
                        loadedClips[name] = fixedClip;
                    }
                });
            });
            
            setTimeout(() => {
                playAnimation('Catwalk Walk');
            }, 1000); 

        },
        undefined, // onProgress
        (error) => { // onError
            console.error('Error al cargar el modelo FBX:', error);
        }
    );

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(width, height);
    renderer.setAnimationLoop(animate);
    renderer.shadowMap.enabled = true;
    
    canvasContainer.appendChild(renderer.domElement);

    // --- CAMBIO: Aumentar la separación de ojos del AnaglyphEffect ---
    // El segundo parámetro controla la separación entre las "cámaras" de cada ojo.
    // El valor por defecto es 0.064. Un valor mayor (ej. 0.1 o 0.15) aumentará el 3D.
    effect = new AnaglyphEffect(renderer, 0.1); // Puedes experimentar con 0.08, 0.1, 0.12, 0.15
    // --- FIN CAMBIO ---

    effect.setSize(width, height);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0); 
    controls.update();

    stats = new Stats();
    statsContainer.appendChild(stats.dom);

    const gui = new GUI({ container: guiContainer, title: 'Controles de Animación' });
    params = { animación: 'Catwalk Walk' };
    guiControl = gui.add(params, 'animación', Object.values(animationsToLoad))
        .name('Animación')
        .onChange((value) => {
            if (loadedClips[value]) {
                playAnimation(value);
            }
        });
        
    window.addEventListener('resize', onWindowResize);

    window.addEventListener('keydown', (event) => {
        const name = animationsToLoad[event.key];
        if (name && loadedClips[name]) {
            playAnimation(name);
        }
    });

    onWindowResize();
}

function playAnimation(name) {
    const clip = loadedClips[name];
    if (!clip) {
        console.warn(`Clip de animación no cargado para: ${name}`);
        return;
    }

    const newAction = mixer.clipAction(clip);
    newAction.reset();
    newAction.setLoop(THREE.LoopRepeat);
    newAction.clampWhenFinished = false;
    newAction.enabled = true;

    if (activeAction) {
        activeAction.fadeOut(0.3);
        newAction.fadeIn(0.3).play();
    } else {
        newAction.play();
    }

    activeAction = newAction;

    if (params) {
        params.animación = name;
        if (guiControl) guiControl.updateDisplay();
    }
}

function onWindowResize() {
    const width = canvasContainer.clientWidth;
    const height = canvasContainer.clientHeight;
    
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    
    renderer.setSize(width, height);
    effect.setSize(width, height);
}

function animate() {
    const delta = clock.getDelta();
    if (mixer) mixer.update(delta);

    // Corrección de foco 3D
    if (controls) {
        const distance = camera.position.distanceTo(controls.target);
        camera.focus = distance;
    }

    effect.render(scene, camera);
    stats.update();
}