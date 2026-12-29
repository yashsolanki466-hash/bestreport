import { embedAssetsInData } from './src/embedAssets.js';
import path from 'path';

async function test() {
    const data = {
        tapestation_images: [
            {
                sample_id: 'C2',
                src: 'C:/Users/pooja/Documents/nodreport/assets/logo.png' // use a valid image
            }
        ]
    };

    const embedded = await embedAssetsInData(data, 'C:/Users/pooja/Documents/nodreport');
    console.log(JSON.stringify(embedded, null, 2).substring(0, 500));
}

test();
