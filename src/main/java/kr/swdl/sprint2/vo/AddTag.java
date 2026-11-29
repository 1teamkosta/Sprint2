package kr.swdl.sprint2.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AddTag {
    private int isMain;
    private int festivalNumber;
    private int tagNumber;
    private String tagName;
    private String color;
}
