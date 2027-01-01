/** The CloudHub v1 title catalogue (data only): the name and colour each
 *  title_id renders as. Titles are owned per account and shown beside the name. */
export interface V1Title {
        name: string;
        color: string;
        variant?: string;
}

export const V1_TITLES: Record<string, V1Title> = {
        title_one_above_all: { name: 'The One Above All', color: '#fde68a' },
        title_fallen: { name: 'The Fallen One', color: '#c4b5fd' },
        title_godslayer: { name: 'Godslayer', color: '#ff3b3b', variant: 'godslayer' }
};
