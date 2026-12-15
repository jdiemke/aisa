/*
Name          : Aisa Demo
Release Date  : TBD
Platform      : JavaScript
Category      : Demo
Notes         : Software rendered demoscene effects written in Typescript
*/

import { Framebuffer } from '@engine/rendering/Framebuffer';
import { AbstractScene } from '@core';
import { SoundManager } from '@sound/SoundManager';
import { Transition } from '@effects/transition/Transition';
import { LoadingScene } from '@examples/demo/parts/LoadingScene';
import { CanvasRecorder } from './canvas-record';
import { DemoControls } from './DemoControls';
import { DemoStats } from './DemoStats';
import { demoOrder, initScene, allProgress } from './SceneLoader';

export class DemoScene extends AbstractScene {

    private soundManager: SoundManager;
    private canvasRecorder: CanvasRecorder;
    private scenes: AbstractScene[];
    private transition: Transition;
    private canvasRef: HTMLCanvasElement;
    private demoStats: DemoStats;
    private demoControls: DemoControls;
    private demoMode: boolean = true; // Set to false to enable JS Rocket connection

    public init(framebuffer: Framebuffer): Promise<any> {
        this.soundManager = new SoundManager();
        this.scenes = new Array<AbstractScene>(demoOrder.length + 1);
        const loadingScene = new LoadingScene();
        this.scenes[0] = loadingScene;
        this.canvasRef = document.getElementById('aisa-canvas') as HTMLCanvasElement;
        this.transition = new Transition();
        this.canvasRecorder = new CanvasRecorder();

        // Set up performance stats panels
        this.demoStats = new DemoStats();
        this.demoStats.init(framebuffer.width);

        // Set up playback controls and HUD
        this.demoControls = new DemoControls();
        this.demoControls.init(
            this.soundManager,
            this.canvasRecorder,
            this.canvasRef,
            framebuffer.width,
            () => this.scenes.length
        );

        const context = this.canvasRef.getContext('2d');

        return allProgress([
            // Transition effect
            this.transition.init(framebuffer),

            // Music
            this.soundManager.loadMusic(require(`@assets/music/lizard.mp3`)),
            // this.soundManager.loadMusic(require(`@assets/sound/showeroflove.mod`)),

            // JS Rocket sync data
            this.soundManager.prepareSync(require('@assets/sound/demo.rocket'), this.demoMode),

            // All scene effects (loaded in parallel, inserted at their correct index)
            ...demoOrder.map(async (element, index) =>
                await import(`${element}`).then(plug => initScene(framebuffer, plug, index + 1, this.scenes))
            ),

        ], (percent: number) => {
            // Show loading progress while assets are downloading
            loadingScene.render(framebuffer, percent);
            context.putImageData(framebuffer.getImageData(), 0, 0);
            this.demoStats.update();
        });
    }

    // Runs after init() resolves
    public onInit(): void {
        // Restore last playback position and apply saved mute state
        this.soundManager.initTimeline();

        // Show the debug / timeline navigator bar
        document.getElementById('debug').style.display = 'block';
    }

    public render(framebuffer: Framebuffer): void {
        this.soundManager.updateMusic();

        const musicProps = this.soundManager.musicProperties;
        if (musicProps === undefined) return;

        const sceneData = musicProps.sceneData;
        const sceneIndex = Math.floor(sceneData.effect);
        const scene = this.scenes[sceneIndex];

        if (sceneData.transitionType === 0) {
            // Run the current effect on its own
            scene.render(framebuffer, musicProps.timeMilliseconds, sceneData);
        } else {
            // Blend two consecutive effects together
            this.transition.render(
                framebuffer,
                scene,
                this.scenes[sceneIndex + 1],
                musicProps.timeMilliseconds,
                sceneData
            );
        }

        // Comment out for release builds
        this.demoControls.draw(this.soundManager);
        this.demoStats.update();
    }
}
